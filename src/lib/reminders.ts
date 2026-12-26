import { format } from 'date-fns';
import type { Habit, HabitLog, StoredPrivateHabit, StoredPrivateHabitLog } from '../db/types.ts';
import { isHabitDueOn, dayKey } from './frequency.ts';
import { pauseOn } from './pauses.ts';
import { weekCount } from './streaks.ts';
import { isDayComplete, logsByDate } from './tracking.ts';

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
 * attendue aujourd'hui (donc pas en pause), pas encore complète aujourd'hui, pas déjà notifiée.
 * « N fois par semaine » se rappelle chaque jour, puis se tait une fois la semaine
 * tenue : `logsByHabit` doit donc couvrir la semaine en cours.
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
    if (!isHabitDueOn(habit.frequency, now) || pauseOn(habit, today)) return false;
    if (alreadyNotified.has(reminderKey(habit.id, now))) return false;
    const byDate = logsByDate(logsByHabit.get(habit.id) ?? []);
    const week = weekCount(habit, byDate, now);
    if (week && week.done >= week.times) return false;
    return !isDayComplete(habit, byDate.get(today));
  });
}

/** Ne garde que les clés du jour (purge les jours précédents au fil de l'eau). */
export function pruneNotifiedKeys(keys: string[], now: Date): string[] {
  const suffix = `@${dayKey(now)}`;
  return keys.filter((k) => k.endsWith(suffix));
}

/**
 * Un rappel privé est-il à donner ? Jugé SANS la clé, sur ce que la section laisse
 * en clair : l'heure, le rythme et les dates de check-in. Le contenu d'un check-in
 * étant illisible, en avoir un suffit à se taire, même s'il est resté sous
 * l'objectif du jour.
 *
 * Rend des identifiants, jamais de quoi nommer l'habitude.
 */
export function duePrivateReminders(
  rows: StoredPrivateHabit[],
  logs: Pick<StoredPrivateHabitLog, 'id' | 'habitId' | 'date'>[],
  now: Date,
  alreadyNotified: ReadonlySet<string>,
): string[] {
  const habits = rows.flatMap<Habit>(({ id, createdAt, archived, reminder }) =>
    reminder
      ? {
          id,
          createdAt,
          archived,
          reminderTime: reminder.time,
          frequency: reminder.frequency,
          tracking: { type: 'BOOLEAN' }, // la présence d'un check-in vaut « fait »
          name: '',
          icon: '',
          color: '',
          activeTimerStartedAt: null,
        }
      : [],
  );
  const byHabit = new Map<string, HabitLog[]>();
  for (const { id, habitId, date } of logs) {
    const entry = { id, habitId, date, createdAt: date };
    byHabit.set(habitId, [...(byHabit.get(habitId) ?? []), entry]);
  }
  return dueReminders(habits, byHabit, now, alreadyNotified).map((h) => h.id);
}
