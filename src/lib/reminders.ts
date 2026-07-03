import { format } from 'date-fns';
import type { Habit, HabitLog } from '../db/types.ts';
import { isHabitDueOn, dayKey } from './frequency.ts';
import { isDayComplete } from './tracking.ts';

/**
 * Rappels par habitude — logique pure, testée. Le déclenchement (interval,
 * Notification API, persistance des « déjà notifiés ») vit dans
 * src/hooks/useReminders.ts. Sans backend, un rappel ne peut partir que si
 * l'app est ouverte : c'est assumé (cf. CLAUDE.md), la fenêtre de tir est donc
 * « l'heure est passée ET pas encore fait ET pas encore notifié aujourd'hui ».
 */

/** Clé d'unicité d'une notification : une seule par habitude et par jour. */
export function reminderKey(habitId: string, date: Date): string {
  return `${habitId}@${dayKey(date)}`;
}

/**
 * Habitudes à notifier maintenant : rappel configuré, heure atteinte, habitude
 * attendue aujourd'hui, pas encore complète aujourd'hui, pas déjà notifiée.
 */
export function dueReminders(
  habits: Habit[],
  logsByHabit: Map<string, HabitLog[]>,
  now: Date,
  alreadyNotified: ReadonlySet<string>,
): Habit[] {
  const hhmm = format(now, 'HH:mm');
  const today = dayKey(now);

  return habits.filter((habit) => {
    if (!habit.reminderTime || habit.archived) return false;
    if (habit.reminderTime > hhmm) return false; // « HH:mm » se compare lexicalement
    if (!isHabitDueOn(habit.frequency, now)) return false;
    if (alreadyNotified.has(reminderKey(habit.id, now))) return false;
    const todayLog = logsByHabit.get(habit.id)?.find((l) => l.date === today);
    return !isDayComplete(habit, todayLog);
  });
}

/** Ne garde que les clés du jour (purge les jours précédents au fil de l'eau). */
export function pruneNotifiedKeys(keys: string[], now: Date): string[] {
  const suffix = `@${dayKey(now)}`;
  return keys.filter((k) => k.endsWith(suffix));
}
