import { db } from '../db/db.ts';
import { buildBackup, type BackupFile } from '../lib/backup.ts';
import type { Profile } from '../lib/profile.ts';

/** Les tables qu'une sauvegarde lit et remplace ; la section privée n'en est pas. */
export const BACKUP_TABLES = [
  db.tasks,
  db.habits,
  db.habitLogs,
  db.earnedBadges,
  db.goals,
  db.milestones,
  db.measurements,
  db.goalReviews,
  db.challenges,
];

/** Tout ce que contient l'app, au format de sauvegarde. */
export async function readAll(profile: Profile | null): Promise<BackupFile> {
  // D'un seul tenant : une coche posée pendant la lecture n'y entre pas à moitié.
  return db.transaction('r', BACKUP_TABLES, async () =>
    buildBackup(
      ...(await Promise.all([
        db.habits.toArray(),
        db.habitLogs.toArray(),
        db.earnedBadges.toArray(),
        db.goals.toArray(),
        db.milestones.toArray(),
        db.measurements.toArray(),
        db.goalReviews.toArray(),
        db.challenges.toArray(),
      ])),
      profile,
      await db.tasks.toArray(),
    ),
  );
}
