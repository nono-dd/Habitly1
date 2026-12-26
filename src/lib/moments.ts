import type { Habit } from '../db/types.ts';

/**
 * Moments de la journée (pur), déduits de l'heure du rappel : rien de plus à remplir
 * en créant une habitude. Celles qui n'ont pas d'heure ferment la marche.
 */
export type Moment = 'morning' | 'afternoon' | 'evening' | 'any';

export const MOMENT_LABELS: Record<Moment, string> = {
  morning: 'Matin',
  afternoon: 'Après-midi',
  evening: 'Soir',
  any: 'Sans heure',
};

const ORDER = Object.keys(MOMENT_LABELS) as Moment[];

export function momentOf({ reminderTime }: Pick<Habit, 'reminderTime'>): Moment {
  if (!reminderTime) return 'any';
  // Avant 5 h, la soirée n'est pas finie.
  if (reminderTime < '05:00' || reminderTime >= '18:00') return 'evening';
  return reminderTime < '12:00' ? 'morning' : 'afternoon';
}

/** Les habitudes par moment, dans l'ordre reçu ; les moments vides n'y sont pas. */
export function byMoment<T extends Pick<Habit, 'reminderTime'>>(
  habits: readonly T[],
): { moment: Moment; habits: T[] }[] {
  return ORDER.map((moment) => ({ moment, habits: habits.filter((h) => momentOf(h) === moment) })).filter(
    (group) => group.habits.length > 0,
  );
}
