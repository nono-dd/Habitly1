import { startOfDay, subDays, addDays, startOfWeek, getDay } from 'date-fns';
import type { Habit, HabitLog, Weekday } from '../db/types.ts';
import { isExpectedDay } from './streaks.ts';
import { isDayComplete } from './tracking.ts';
import { dayKey, WEEKDAY_LABELS, WEEKDAYS_ORDERED } from './frequency.ts';

/**
 * PHASE 2 — agrégations pour l'écran Stats. Pur, testable.
 * Taux de complétion = jours complets (cf. `isDayComplete`) / jours attendus.
 */

export interface HabitRate {
  habit: Habit;
  pct: number;
}

/** Taux de complétion par habitude sur les `days` derniers jours (défaut 30). */
export function completionRates(
  habits: Habit[],
  logsByHabit: Map<string, Map<string, HabitLog>>,
  ref: Date,
  days = 30,
): HabitRate[] {
  const today = startOfDay(ref);
  return habits.map((habit) => {
    const byDate = logsByHabit.get(habit.id);
    let expected = 0;
    let done = 0;
    for (let i = 0; i < days; i++) {
      const d = subDays(today, i);
      if (!isExpectedDay(d, habit)) continue;
      expected++;
      if (isDayComplete(habit, byDate?.get(dayKey(d)))) done++;
    }
    return { habit, pct: expected === 0 ? 0 : Math.round((done / expected) * 100) };
  });
}

export interface GlobalTrend {
  /** Taux global des `days` derniers jours (toutes habitudes confondues). */
  pct: number;
  /** Écart en points vs les `days` jours PRÉCÉDENTS, null si aucune donnée avant
   *  (fenêtre sans aucun jour attendu — app plus récente que 2 × `days`). */
  deltaPct: number | null;
}

/**
 * Taux global sur les `days` derniers jours et tendance vs la fenêtre d'avant
 * (« +12 pts vs les 30 jours précédents »). Même définition du taux que
 * `completionRates`, agrégée sur toutes les habitudes.
 */
export function globalTrend(
  habits: Habit[],
  logsByHabit: Map<string, Map<string, HabitLog>>,
  ref: Date,
  days = 30,
): GlobalTrend | null {
  const today = startOfDay(ref);
  const windowRate = (offset: number): number | null => {
    let expected = 0;
    let done = 0;
    for (let i = offset; i < offset + days; i++) {
      const d = subDays(today, i);
      for (const habit of habits) {
        if (!isExpectedDay(d, habit)) continue;
        expected++;
        if (isDayComplete(habit, logsByHabit.get(habit.id)?.get(dayKey(d)))) done++;
      }
    }
    return expected === 0 ? null : Math.round((done / expected) * 100);
  };

  const current = windowRate(0);
  if (current === null) return null;
  const previous = windowRate(days);
  return { pct: current, deltaPct: previous === null ? null : current - previous };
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
  const byHabitAndDate = new Map<string, Map<string, HabitLog>>();
  for (const log of allLogs) {
    let byDate = byHabitAndDate.get(log.habitId);
    if (!byDate) {
      byDate = new Map();
      byHabitAndDate.set(log.habitId, byDate);
    }
    byDate.set(log.date, log);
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
        if (isDayComplete(habit, byHabitAndDate.get(habit.id)?.get(dayKey(d)))) done++;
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

/**
 * Ratio de complétion global (0-100) pour un jour donné, toutes habitudes
 * actives dues ce jour-là confondues. `null` si aucune habitude n'était due
 * (cellule neutre pour la heatmap mensuelle — pas 0%, qui signifierait « tout
 * raté » plutôt que « rien à faire »).
 */
export function dailyCompletionRatio(
  habits: Habit[],
  logsByHabit: Map<string, Map<string, HabitLog>>,
  date: Date,
): number | null {
  let expected = 0;
  let done = 0;
  for (const habit of habits) {
    if (!isExpectedDay(date, habit)) continue;
    expected++;
    if (isDayComplete(habit, logsByHabit.get(habit.id)?.get(dayKey(date)))) done++;
  }
  return expected === 0 ? null : Math.round((done / expected) * 100);
}

export interface WeekdayRate {
  weekday: Weekday;
  label: string;
  pct: number;
  /** Nombre de jours attendus ayant contribué au taux — distingue « 0% raté »
   *  de « 0% aucune donnée » (ex. un jour de semaine jamais dû sur la fenêtre). */
  sampleSize: number;
}

/**
 * Taux de complétion agrégé par jour de semaine (lun→dim), toutes habitudes
 * confondues, sur les `days` derniers jours (défaut 30, aligné sur
 * `completionRates`).
 */
export function weekdayCompletionRates(
  habits: Habit[],
  logsByHabit: Map<string, Map<string, HabitLog>>,
  ref: Date,
  days = 30,
): WeekdayRate[] {
  const today = startOfDay(ref);
  const buckets = new Map<Weekday, { expected: number; done: number }>();
  for (const wd of WEEKDAYS_ORDERED) buckets.set(wd, { expected: 0, done: 0 });

  for (let i = 0; i < days; i++) {
    const d = subDays(today, i);
    const bucket = buckets.get(getDay(d) as Weekday)!;
    for (const habit of habits) {
      if (!isExpectedDay(d, habit)) continue;
      bucket.expected++;
      if (isDayComplete(habit, logsByHabit.get(habit.id)?.get(dayKey(d)))) bucket.done++;
    }
  }

  return WEEKDAYS_ORDERED.map((weekday) => {
    const b = buckets.get(weekday)!;
    return {
      weekday,
      label: WEEKDAY_LABELS[weekday],
      pct: b.expected === 0 ? 0 : Math.round((b.done / b.expected) * 100),
      sampleSize: b.expected,
    };
  });
}
