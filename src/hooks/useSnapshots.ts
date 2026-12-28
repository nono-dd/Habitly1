import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Snapshot } from '../db/types.ts';
import type { BackupFile } from '../lib/backup.ts';
import { dayKey } from '../lib/frequency.ts';
import type { Profile } from '../lib/profile.ts';
import { readAll, BACKUP_TABLES } from './backupTables.ts';

/**
 * Copies gardées DANS l'app : une par jour d'utilisation, et une juste avant chaque
 * remplacement des données. Elles rattrapent une erreur ou un mauvais import, pas un
 * effacement par le navigateur, qui les emporterait aussi : l'export reste nécessaire.
 * La section privée n'y est pas, elle a son propre export.
 */

/** Une semaine de copies quotidiennes. */
export const DAILY_KEPT = 7;
export const BEFORE_KEPT = 3;

export function hasBackupData(backup: BackupFile): boolean {
  return [backup.habits, backup.habitLogs, backup.earnedBadges, backup.goals, backup.milestones,
    backup.measurements, backup.goalReviews, backup.challenges, backup.tasks ?? []].some(rows => rows.length > 0);
}

/** Garde les plus récentes de chaque sorte, dans la transaction de l'appelant. */
export async function saveSnapshot(kind: Snapshot['kind'], id: string, backup: BackupFile): Promise<void> {
  await db.snapshots.put({
    id,
    kind,
    createdAt: backup.exportedAt,
    habits: backup.habits.length,
    habitLogs: backup.habitLogs.length,
    goals: backup.goals.length,
    ...(backup.tasks ? { tasks: backup.tasks.length } : {}),
    // En texte : relire la liste ne reconstruit pas des milliers d'objets.
    data: JSON.stringify(backup),
  });
  const ids = await db.snapshots.where('kind').equals(kind).primaryKeys();
  await db.snapshots.bulkDelete(ids.sort().slice(0, -(kind === 'daily' ? DAILY_KEPT : BEFORE_KEPT)));
}

/** La copie du jour, une seule fois, et jamais d'une app vide : elle chasserait les bonnes. */
export async function takeDailySnapshot(profile: Profile | null, now: Date): Promise<void> {
  const id = dayKey(now);
  await db.transaction('rw', [...BACKUP_TABLES, db.snapshots], async () => {
    if (await db.snapshots.get(id)) return;
    const backup = await readAll(profile);
    if (!hasBackupData(backup)) return;
    await saveSnapshot('daily', id, backup);
  });
}

/** Prend la copie du jour dans un moment libre, à l'ouverture puis à chaque nouveau jour. */
export function useDailySnapshot(profile: Profile | null, todayKey: string): void {
  const ready = profile !== null;
  useEffect(() => {
    if (!ready) return;
    // Un filet de plus, jamais une gêne : s'il échoue (place manquante), l'app continue.
    const take = () => void takeDailySnapshot(profile, new Date()).catch(() => {});
    const id = window.setTimeout(take, 4000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- le profil du moment suffit
  }, [ready, todayKey]);
}

/** De la plus récente à la plus ancienne. */
export function useSnapshots(): Snapshot[] | undefined {
  return useLiveQuery(
    async () => (await db.snapshots.toArray()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [],
  );
}
