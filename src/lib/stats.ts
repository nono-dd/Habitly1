import { startOfDay, subDays, addDays, startOfWeek } from 'date-fns';
import type { Habit, HabitLog } from '../db/types.ts';
import { isExpectedDay } from './streaks.ts';
import { dayKey } from './frequency.ts';

/**
 * PHASE 2 — agrégations pour l'écran Stats. Pur, testable.
 * Taux de complétion = jours validés / jours attendus sur la fenêtre.
 */

export interface HabitRate {
  habit: Habit;
  pct: number;
}

/** Taux de complétion par habitude sur les `days` derniers jours (défaut 30). */
export function completionRates(
  habits: Habit[],
  logsByHabit: Map<string, Set<string>>,
  ref: Date,
  days = 30,
): HabitRate[] {
  const today = startOfDay(ref);
  return habits.map((habit) => {
    const logged = logsByHabit.get(habit.id) ?? new Set<string>();
    let expected = 0;
    let done = 0;
    for (let i = 0; i < days; i++) {
      const d = subDays(today, i);
      if (!isExpectedDay(d, habit)) continue;
      expected++;
      if (logged.has(dayKey(d))) done++;
    }
    return { habit, pct: expected === 0 ? 0 : Math.round((done / expected) * 100) };
  });
}

export interface WeekBar {
  key: string;
  label: string;
  pct: number;
}

/**
 * Taux de complétion hebdomadaire (toutes habitudes confondues) sur les `weeks`
 * dernières semaines (défaut 8), de la plus ancienne à « cette semaine ».
 */
export function weeklyCompletion(
  habits: Habit[],
  allLogs: HabitLog[],
  ref: Date,
  weeks = 8,
): WeekBar[] {
  const loggedByHabit = new Map<string, Set<string>>();
  for (const log of allLogs) {
    let set = loggedByHabit.get(log.habitId);
    if (!set) {
      set = new Set();
      loggedByHabit.set(log.habitId, set);
    }
    set.add(log.date);
  }

  const thisWeekStart = startOfWeek(startOfDay(ref), { weekStartsOn: 1 });
  const bars: WeekBar[] = [];

  for (let w = weeks - 1; w >= 0; w--) {
    const weekStart = subDays(thisWeekStart, w * 7);
    let expected = 0;
    let done = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      if (d.getTime() > startOfDay(ref).getTime()) break; // pas le futur
      for (const habit of habits) {
        if (!isExpectedDay(d, habit)) continue;
        expected++;
        if (loggedByHabit.get(habit.id)?.has(dayKey(d))) done++;
      }
    }
    const isCurrent = w === 0;
    bars.push({
      key: `w-${w}`,
      label: isCurrent ? 'Cette sem.' : `S-${w}`,
      pct: expected === 0 ? 0 : Math.round((done / expected) * 100),
    });
  }
  return bars;
}
