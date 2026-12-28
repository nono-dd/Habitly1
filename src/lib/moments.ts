import type { Habit } from '../db/types.ts';

/**
 * Moments de la journée choisis par l'utilisateur ; un rappel ne constitue
 * pas un choix de moment. Les anciennes habitudes restent sans moment.
 */
export type Moment = 'morning' | 'afternoon' | 'evening' | 'any';

export const MOMENT_LABELS: Record<Moment, string> = {
  morning: 'Matin',
  afternoon: 'Après-midi',
  evening: 'Soir',
  any: 'Sans moment',
};

const ORDER = Object.keys(MOMENT_LABELS) as Moment[];

export function momentOf({ moment }: Pick<Habit, 'moment' | 'reminderTime'>): Moment {
  return moment ?? 'any';
}

/** Les habitudes par moment, dans l'ordre reçu ; les moments vides n'y sont pas. */
export function byMoment<T extends Pick<Habit, 'moment' | 'reminderTime'>>(
  habits: readonly T[],
): { moment: Moment; habits: T[] }[] {
  return ORDER.map((moment) => ({ moment, habits: habits.filter((h) => momentOf(h) === moment) })).filter(
    (group) => group.habits.length > 0,
  );
}
