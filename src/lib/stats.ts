import { startOfDay, subDays, addDays, startOfWeek, getDay } from 'date-fns';
import type { Habit, HabitLog, Weekday } from '../db/types.ts';
import { expectedDays, firstCountedDay, frequencyOn } from './streaks.ts';
import { isDayComplete } from './tracking.ts';
import { dayKey, quotaOf, WEEKDAY_LABELS, WEEKDAYS_ORDERED } from './frequency.ts';

/**
 * PHASE 2 — agrégations pour l'écran Stats. Pur, testable.
 * Taux de complétion = jours complets (cf. `isDayComplete`) / jours attendus.
 */

/** Ce qu'il faut pour juger les jours d'une habitude, préparé une seule fois. */
export function judge(habit: Habit, byDate: Map<string, HabitLog> | undefined) {
  // Les jours d'avant la création ne comptent pas (cf. firstCountedDay).
  const first = firstCountedDay(habit, byDate?.values());
  const isExpected = expectedDays(habit, byDate);
  return {
    habit,
    expected: (d: Date, key: string) => key >= first && isExpected(d),
    done: (key: string) => isDayComplete(habit, byDate?.get(key)),
  };
}

export interface HabitRate {
  habit: Habit;
  /** Ce que le taux résume : `done` jours tenus sur `expected` prévus. */
  done: number;
  expected: number;
  /** `null` : rien n'était encore attendu sur la période. « 0 % » dirait à tort
   *  que tout a été manqué. */
  pct: number | null;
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
    const judged = judge(habit, logsByHabit.get(habit.id));
    let expected = 0;
    let done = 0;
    for (let i = 0; i < days; i++) {
      const d = subDays(today, i);
      const key = dayKey(d);
      if (!judged.expected(d, key)) continue;
      expected++;
      if (judged.done(key)) done++;
    }
    return { habit, done, expected, pct: expected === 0 ? null : Math.round((done / expected) * 100) };
  });
}

export interface GlobalTrend {
  /** Taux global des `days` derniers jours (toutes habitudes confondues). */
  pct: number;
  /** Ce que le taux résume : `done` fois tenues sur `expected` prévues. */
  done: number;
  expected: number;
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
  const judged = habits.map((h) => judge(h, logsByHabit.get(h.id)));
  const windowRate = (offset: number) => {
    let expected = 0;
    let done = 0;
    for (let i = offset; i < offset + days; i++) {
      const d = subDays(today, i);
      const key = dayKey(d);
      for (const j of judged) {
        if (!j.expected(d, key)) continue;
        expected++;
        if (j.done(key)) done++;
      }
    }
    return expected === 0 ? null : { done, expected, pct: Math.round((done / expected) * 100) };
  };

  const current = windowRate(0);
  if (current === null) return null;
  const previous = windowRate(days);
  return { ...current, deltaPct: previous === null ? null : current.pct - previous.pct };
}

export interface WeekBar {
  key: string;
  label: string;
  /** `null` : rien n'était attendu cette semaine-là (tout en pause, par exemple). */
  pct: number | null;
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
  const judged = habits.map((h) => judge(h, byHabitAndDate.get(h.id)));
  const bars: WeekBar[] = [];

  for (let w = weeks - 1; w >= 0; w--) {
    const weekStart = subDays(thisWeekStart, w * 7);
    let expected = 0;
    let done = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      if (d.getTime() > startOfDay(ref).getTime()) break; // pas le futur
      const key = dayKey(d);
      for (const j of judged) {
        if (!j.expected(d, key)) continue;
        expected++;
        if (j.done(key)) done++;
      }
    }
    const isCurrent = w === 0;
    bars.push({
      key: `w-${w}`,
      label: isCurrent ? 'S' : `S-${w}`,
      pct: expected === 0 ? null : Math.round((done / expected) * 100),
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
  const key = dayKey(date);
  let expected = 0;
  let done = 0;
  for (const habit of habits) {
    const judged = judge(habit, logsByHabit.get(habit.id));
    if (!judged.expected(date, key)) continue;
    expected++;
    if (judged.done(key)) done++;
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
 * `completionRates`). « N fois par semaine » ou « par mois » en est exclu : ses manques
 * tombent toujours en fin de période, le dimanche passerait à tort pour un mauvais jour.
 */
export function weekdayCompletionRates(
  habits: Habit[],
  logsByHabit: Map<string, Map<string, HabitLog>>,
  ref: Date,
  days = 30,
): WeekdayRate[] {
  const today = startOfDay(ref);
  const judged = habits.map((h) => judge(h, logsByHabit.get(h.id)));
  const buckets = new Map<Weekday, { expected: number; done: number }>();
  for (const wd of WEEKDAYS_ORDERED) buckets.set(wd, { expected: 0, done: 0 });

  for (let i = 0; i < days; i++) {
    const d = subDays(today, i);
    const key = dayKey(d);
    const bucket = buckets.get(getDay(d) as Weekday)!;
    for (const j of judged) {
      if (quotaOf(frequencyOn(d, j.habit)) || !j.expected(d, key)) continue;
      bucket.expected++;
      if (j.done(key)) bucket.done++;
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
