import { addDays, subDays } from 'date-fns';
import type { Habit, HabitLog, Weekday } from '../db/types.ts';
import { expectedDays, historicalResult } from './streaks.ts';
import { regularity, fixedDayRatio, closedWeeklyRegularity, closedWeekdayRates } from './regularity.ts';

/** Daily historical verdict; flexible periods are never assigned to fake days. */
export function judge(habit: Habit, byDate: Map<string, HabitLog> | undefined) {
  const isExpected = expectedDays(habit, byDate);
  return {
    habit,
    expected: (d: Date, key: string) => isExpected(d) && historicalResult(habit, byDate?.get(key)) !== null,
    done: (key: string) => historicalResult(habit, byDate?.get(key)) === true,
  };
}

export interface HabitRate {
  habit: Habit;
  done: number;
  expected: number;
  pct: number | null;
}

export function completionRates(habits: Habit[], logsByHabit: Map<string, Map<string, HabitLog>>, ref: Date, days = 30): HabitRate[] {
  return habits.map(habit => regularity(habit, logsByHabit.get(habit.id), ref, days));
}

export interface GlobalTrend {
  pct: number;
  done: number;
  expected: number;
  deltaPct: number | null;
}

export function globalTrend(habits: Habit[], logsByHabit: Map<string, Map<string, HabitLog>>, ref: Date, days = 30): GlobalTrend | null {
  const windowRate = (end: Date) => {
    const rates = completionRates(habits, logsByHabit, end, days);
    const done = rates.reduce((sum, rate) => sum + rate.done, 0);
    const expected = rates.reduce((sum, rate) => sum + rate.expected, 0);
    return expected ? {done, expected, pct: Math.round(100 * done / expected)} : null;
  };
  const current = windowRate(ref);
  if (!current) return null;
  const prev = windowRate(subDays(ref, days));
  return {...current, deltaPct: prev ? current.pct - prev.pct : null};
}

export interface WeekBar {
  key: string;
  label: string;
  pct: number | null;
}

export function weeklyCompletion(habits: Habit[], allLogs: HabitLog[], ref: Date, weeks = 8): WeekBar[] {
  const byHabit = new Map<string, Map<string, HabitLog>>();
  for (const log of allLogs) {
    if (!byHabit.has(log.habitId)) byHabit.set(log.habitId, new Map());
    byHabit.get(log.habitId)!.set(log.date, log);
  }
  return closedWeeklyRegularity(habits, byHabit, ref, weeks);
}

/** Historical day, considered closed. Call fixedDayRatio for a live calendar. */
export function dailyCompletionRatio(habits: Habit[], logsByHabit: Map<string, Map<string, HabitLog>>, date: Date): number | null {
  return fixedDayRatio(habits, logsByHabit, date, addDays(date, 1));
}

export interface WeekdayRate {
  weekday: Weekday;
  label: string;
  pct: number;
  sampleSize: number;
}

export function weekdayCompletionRates(habits: Habit[], logsByHabit: Map<string, Map<string, HabitLog>>, ref: Date, days = 30): WeekdayRate[] {
  return closedWeekdayRates(habits, logsByHabit, ref, days);
}
