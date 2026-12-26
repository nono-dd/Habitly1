import type { Habit, HabitLog } from '../db/types.ts';
import { dayKey } from './frequency.ts';
import { pauseOn } from './pauses.ts';
import { expectedDays, firstCountedDay, isScheduledDay } from './streaks.ts';
import { isDayComplete } from './tracking.ts';

/**
 * Ce qu'un jour a été pour une habitude (pur). Source unique de tout ce qui
 * dessine un jour — tableau, semaine, grilles — pour qu'un même jour n'ait jamais
 * deux apparences.
 *
 *   done    fait, y compris un jour où rien n'était prévu
 *   missed  attendu et pas fait
 *   frozen  attendu et pas fait, mais un gel a sauvé la série
 *   paused  passé, ou habitude en pause
 *   rest    rien de prévu, ou habitude pas encore créée
 *   todo    attendu aujourd'hui : la journée n'est pas finie
 *   future  à venir
 */
export type DayState = 'done' | 'missed' | 'frozen' | 'paused' | 'rest' | 'todo' | 'future';

export const DAY_STATE_LABELS: Record<DayState, string> = {
  done: 'Fait',
  missed: 'Manqué',
  frozen: 'Gelé',
  paused: 'Passé',
  rest: 'Rien de prévu',
  todo: 'À faire',
  future: 'À venir',
};

/** Prépare une habitude et rend le verdict jour par jour. `frozenDays` vient de
 *  `scanStreaks`, qui a besoin de tout l'historique. */
export function dayStates(
  habit: Habit,
  byDate: ReadonlyMap<string, HabitLog>,
  today: Date,
  frozenDays: readonly string[],
): (date: Date) => DayState {
  const todayKey = dayKey(today);
  const first = firstCountedDay(habit, byDate.values());
  const isExpected = expectedDays(habit, byDate);
  const frozen = new Set(frozenDays);

  return (date) => {
    const key = dayKey(date);
    if (key > todayKey) return 'future';
    if (isDayComplete(habit, byDate.get(key))) return 'done';
    if (key < first || !isScheduledDay(date, habit)) return 'rest';
    if (pauseOn(habit, key)) return 'paused';
    if (frozen.has(key)) return 'frozen';
    if (!isExpected(date)) return 'rest';
    return key === todayKey ? 'todo' : 'missed';
  };
}
