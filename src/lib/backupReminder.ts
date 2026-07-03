import { differenceInCalendarDays } from 'date-fns';

/** Jours sans export au-delà desquels le rappel s'affiche sur l'accueil. */
export const BACKUP_REMINDER_DAYS = 30;

/**
 * Rappel « pense à exporter une sauvegarde » : les données ne vivent que dans
 * IndexedDB (pas de backend, cf. CLAUDE.md), l'export JSON est la seule
 * protection contre une perte. Référence = dernier export, sinon première
 * ouverture de l'app (pour ne pas harceler un nouvel utilisateur dès le jour 1).
 */
export function needsBackupReminder(
  lastBackupAt: string | null,
  firstSeenAt: string | null,
  now: Date,
): boolean {
  const ref = lastBackupAt ?? firstSeenAt;
  if (!ref) return false;
  const refDate = new Date(ref);
  if (Number.isNaN(refDate.getTime())) return false;
  return differenceInCalendarDays(now, refDate) >= BACKUP_REMINDER_DAYS;
}
