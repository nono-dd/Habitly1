import { db } from '../db/db.ts';
import { buildBackup, parseBackup } from '../lib/backup.ts';

/**
 * Export / import de toutes les données. Seule couche qui lit/écrit `db` pour la
 * sauvegarde — l'écran Réglages n'appelle jamais Dexie directement.
 */

export interface ImportSummary {
  habits: number;
  habitLogs: number;
  earnedBadges: number;
  goals: number;
  milestones: number;
  measurements: number;
  goalReviews: number;
  challenges: number;
}

const LAST_BACKUP_KEY = 'habit-tracker:lastBackupAt';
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
 *  objectifs (avec étapes, relevés et révisions) et défis mensuels. */
export async function exportBackup(): Promise<void> {
  const [habits, habitLogs, earnedBadges, goals, milestones, measurements, goalReviews, challenges] =
    await Promise.all([
      db.habits.toArray(),
      db.habitLogs.toArray(),
      db.earnedBadges.toArray(),
      db.goals.toArray(),
      db.milestones.toArray(),
      db.measurements.toArray(),
      db.goalReviews.toArray(),
      db.challenges.toArray(),
    ]);
  const backup = buildBackup(habits, habitLogs, earnedBadges, goals, milestones, measurements, goalReviews, challenges);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `suivi-habitudes-${backup.exportedAt.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  localStorage.setItem(LAST_BACKUP_KEY, backup.exportedAt);
}

/**
 * Importe un fichier de sauvegarde : REMPLACE toutes les données actuelles (pas de
 * fusion — un outil de restauration mono-utilisateur, pas une synchronisation).
 * La confirmation destructive est à la charge de l'appelant (UI).
 */
export async function importBackup(file: File): Promise<ImportSummary> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new Error('Fichier JSON invalide.');
  }

  const result = parseBackup(json);
  if (!result.ok) throw new Error(result.error);
  const { habits, habitLogs, earnedBadges, goals, milestones, measurements, goalReviews, challenges } =
    result.data;

  await db.transaction(
    'rw',
    [
      db.habits,
      db.habitLogs,
      db.earnedBadges,
      db.goals,
      db.milestones,
      db.measurements,
      db.goalReviews,
      db.challenges,
    ],
    async () => {
      await Promise.all([
        db.habits.clear(),
        db.habitLogs.clear(),
        db.earnedBadges.clear(),
        db.goals.clear(),
        db.milestones.clear(),
        db.measurements.clear(),
        db.goalReviews.clear(),
        db.challenges.clear(),
      ]);
      await Promise.all([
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
    habits: habits.length,
    habitLogs: habitLogs.length,
    earnedBadges: earnedBadges.length,
    goals: goals.length,
    milestones: milestones.length,
    measurements: measurements.length,
    goalReviews: goalReviews.length,
    challenges: challenges.length,
  };
}
