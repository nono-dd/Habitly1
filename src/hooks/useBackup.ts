import { db } from '../db/db.ts';
import { parseBackup, type BackupFile } from '../lib/backup.ts';
import type { Profile } from '../lib/profile.ts';
import { BACKUP_TABLES, readAll } from './backupTables.ts';
import { saveSnapshot, hasBackupData } from './useSnapshots.ts';
import { timerState } from '../lib/tracking.ts';

/**
 * Export / import de toutes les données. Seule couche qui lit/écrit `db` pour la
 * sauvegarde — l'écran Réglages n'appelle jamais Dexie directement.
 *
 * Le profil, lui, ne vit pas dans `db` (c'est du localStorage, cf. useProfile) :
 * cette couche le fait seulement TRANSITER — l'appelant le fournit à l'export et
 * décide quoi faire du profil importé (l'écran Réglages a déjà son propre
 * `useProfile()`, c'est lui qui persiste, pas ce module).
 */

export interface ImportSummary {
  tasks?: number;
  habits: number;
  habitLogs: number;
  earnedBadges: number;
  goals: number;
  milestones: number;
  measurements: number;
  goalReviews: number;
  challenges: number;
  /** Profil trouvé dans le fichier importé, ou `null` (sauvegarde plus ancienne,
   *  ou profil structurellement invalide) — à l'appelant de le persister. */
  profile: Profile | null;
}

export const LAST_BACKUP_KEY = 'habit-tracker:lastBackupAt';
const FIRST_SEEN_KEY = 'habit-tracker:firstSeenAt';

/** Date du dernier export (ISO), ou null si jamais exporté sur cet appareil. */
export function getLastBackupAt(): string | null {
  return localStorage.getItem(LAST_BACKUP_KEY);
}

/** Première ouverture de l'app (posée à la volée) : référence du rappel de
 *  sauvegarde tant qu'aucun export n'a jamais été fait. */
export function getFirstSeenAt(): string {
  let v = localStorage.getItem(FIRST_SEEN_KEY);
  if (!v) {
    v = new Date().toISOString();
    localStorage.setItem(FIRST_SEEN_KEY, v);
  }
  return v;
}

/** Télécharge un fichier JSON contenant toutes les habitudes, check-ins, badges,
 *  objectifs (avec étapes, relevés et révisions), défis mensuels et le profil
 *  (fourni par l'appelant, cf. note de tête de fichier). */
export async function exportBackup(profile: Profile | null): Promise<void> {
  const backup = await readAll(profile);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `suivi-habitudes-${backup.exportedAt.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  localStorage.setItem(LAST_BACKUP_KEY, backup.exportedAt);
}

function readBackup(text: string): BackupFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Fichier JSON invalide.');
  }
  const result = parseBackup(json);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

export interface BackupCounts {
  tasks?: number;
  habits: number;
  habitLogs: number;
  goals: number;
}

/** Ce que contient le fichier et ce qu'il remplacerait : de quoi décider avant
 *  d'écraser. N'écrit rien ; lève la même erreur que l'import si le fichier est illisible. */
export async function previewBackup(
  file: File,
): Promise<{ exportedAt: string; incoming: BackupCounts; current: BackupCounts }> {
  const data = readBackup(await file.text());
  const [habits, habitLogs, goals, tasks] = await Promise.all([
    db.habits.count(),
    db.habitLogs.count(),
    db.goals.count(),
    db.tasks.count(),
  ]);
  return {
    exportedAt: data.exportedAt,
    incoming: { ...(data.tasks ? { tasks: data.tasks.length } : {}), habits: data.habits.length, habitLogs: data.habitLogs.length, goals: data.goals.length },
    current: { habits, habitLogs, goals, ...(data.tasks ? { tasks } : {}) },
  };
}

/**
 * Importe un fichier de sauvegarde : REMPLACE toutes les données actuelles (pas de
 * fusion — un outil de restauration mono-utilisateur, pas une synchronisation).
 * La confirmation destructive est à la charge de l'appelant (UI).
 *
 * @param current profil en place, à garder avec la copie d'avant.
 */
export async function importBackup(file: File, current: Profile | null = null): Promise<ImportSummary> {
  return replaceAll(readBackup(await file.text()), current);
}

/** Revient à une copie gardée dans l'app (cf. useSnapshots). */
export async function restoreSnapshot(id: string, current: Profile | null): Promise<ImportSummary> {
  const snapshot = await db.snapshots.get(id);
  if (!snapshot) throw new Error('Cette copie n’existe plus.');
  return replaceAll(readBackup(snapshot.data), current);
}

/** Remplace tout, en gardant d'abord une copie de ce qui s'en va : l'un ne se fait pas
 *  sans l'autre. */
async function replaceAll(backup: BackupFile, current: Profile | null): Promise<ImportSummary> {
  const { habits, habitLogs, earnedBadges, goals, milestones, measurements, goalReviews, challenges, profile } =
    backup;

  await db.transaction(
    'rw',
    [...BACKUP_TABLES, db.snapshots, db.privateHabits],
    async () => {
      const incoming = habits.filter(h => timerState(h) !== 'idle');
      if (incoming.some(h => h.archived) || incoming.length + await db.privateHabits.filter(h => timerState(h) !== 'idle').count() > 1) {
        throw new Error('Des chronomètres ouverts sont incompatibles avec cette restauration. Arrête les sessions avant de réessayer.');
      }
      const before = await readAll(current);
      if (hasBackupData(before)) {
        await saveSnapshot('before', before.exportedAt, before);
      }
      await Promise.all(BACKUP_TABLES.filter(table => table !== db.tasks || backup.tasks !== undefined).map((table) => table.clear()));
      await Promise.all([
        db.tasks.bulkAdd(backup.tasks ?? []),
        db.habits.bulkAdd(habits),
        db.habitLogs.bulkAdd(habitLogs),
        db.earnedBadges.bulkAdd(earnedBadges),
        db.goals.bulkAdd(goals),
        db.milestones.bulkAdd(milestones),
        db.measurements.bulkAdd(measurements),
        db.goalReviews.bulkAdd(goalReviews),
        db.challenges.bulkAdd(challenges),
      ]);
    },
  );

  return {
    ...(backup.tasks ? { tasks: backup.tasks.length } : {}),
    habits: habits.length,
    habitLogs: habitLogs.length,
    earnedBadges: earnedBadges.length,
    goals: goals.length,
    milestones: milestones.length,
    measurements: measurements.length,
    goalReviews: goalReviews.length,
    challenges: challenges.length,
    profile,
  };
}
