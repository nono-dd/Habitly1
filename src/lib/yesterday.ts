import { subDays } from 'date-fns';
import type { HabitLog } from '../db/types.ts';
import type { DayState } from './dayState.ts';
import { dayKey } from './frequency.ts';

/** En dehors de cette fenêtre, l'habitude est délaissée, pas oubliée. */
const RECENT_DAYS = 14;

/**
 * Hier semble-t-il oublié ? Prévu, resté sans la moindre saisie, pour une habitude
 * tenue ces deux dernières semaines. Une quantité entamée ou une note montrent qu'on y
 * a pensé, et relancer chaque matin une habitude abandonnée ne serait qu'un reproche.
 */
export function forgotYesterday(
  stateOf: (date: Date) => DayState,
  byDate: ReadonlyMap<string, HabitLog>,
  today: Date,
): boolean {
  const yesterday = subDays(today, 1);
  const state = stateOf(yesterday);
  if ((state !== 'missed' && state !== 'frozen') || byDate.has(dayKey(yesterday))) return false;
  for (let i = 2; i <= RECENT_DAYS + 1; i++) if (stateOf(subDays(today, i)) === 'done') return true;
  return false;
}

/** « Hier n'est pas rempli pour Lire et Méditer. » Au-delà de deux, on compte. */
export function describeForgotten(names: readonly string[]): string {
  const what = names.length <= 2 ? names.join(' et ') : `${names.length} habitudes`;
  return `Hier n’est pas rempli pour ${what}.`;
}
