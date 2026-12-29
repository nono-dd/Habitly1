import type { Frequency, TrackingType } from '../db/types.ts';
import type { HabitDraft } from '../hooks/useHabits.ts';
import { guessLook } from '../constants/habitLooks.ts';
import { obviousMeasure } from '../constants/measures.ts';
import { dayKey, nextDueDate } from './frequency.ts';
import { parseHabitPhrase, type HabitPhrase } from './habitPhrase.ts';
import { HABIT_NAME_MAX_LENGTH, sanitizeText } from './validation.ts';

function frequencyOf({ days, times, monthly, every }: HabitPhrase, today: Date): Frequency {
  if (every) {
    const from = days ? nextDueDate({ type: 'SPECIFIC_DAYS', days }, today)! : today;
    return { type: 'EVERY_N_DAYS', every, from: dayKey(from) };
  }
  if (times) return times === 7 ? { type: 'DAILY' } : { type: 'TIMES_PER_WEEK', times };
  if (monthly) return { type: 'TIMES_PER_MONTH', times: monthly };
  return days && days.length < 7 ? { type: 'SPECIFIC_DAYS', days } : { type: 'DAILY' };
}

/**
 * Une habitude entière à partir d'une phrase, avec les mêmes valeurs par défaut que le
 * formulaire complet. Sert là où l'on crée une habitude en passant (un défi).
 */
export function habitFromPhrase(
  text: string,
  usedColors: readonly string[],
  today: Date,
): { draft: HabitDraft; unsupported?: string } {
  const phrase = parseHabitPhrase(text);
  const name = sanitizeText(phrase.name, HABIT_NAME_MAX_LENGTH);
  const goal = phrase.goal ?? (phrase.unsupported ? undefined : obviousMeasure(name));
  const tracking: TrackingType = goal
    ? { type: 'QUANTITY', unit: goal.unit, target: goal.target, inputMode: goal.mode === 'duration' ? 'timer' : 'manual' }
    : { type: 'BOOLEAN' };
  return {
    draft: {
      name,
      ...guessLook(text, usedColors),
      frequency: frequencyOf(phrase, today),
      tracking,
      ...(phrase.reminderTime ? { reminderTime: phrase.reminderTime } : {}),
    },
    ...(phrase.unsupported ? { unsupported: phrase.unsupported } : {}),
  };
}
