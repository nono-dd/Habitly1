import { addDays, addMonths, differenceInCalendarDays, endOfYear, parseISO, startOfYear, startOfDay } from 'date-fns';
import type { EarnedBadge, Habit, HabitLog } from '../db/types.ts';
import { dayKey } from './frequency.ts';
import { judge } from './stats.ts';
import { regularity } from './regularity.ts';
import { scanStreaks } from './streaks.ts';
import { trackingOf } from './tracking.ts';

/**
 * Bilan d'une année (pur) : ce qui a été fait du 1er janvier au 31 décembre, ou jusqu'à
 * aujourd'hui. Recalculé à l'ouverture, jamais stocké. Les habitudes archivées y ont
 * leur place : elles ont fait partie de l'année.
 */
export interface YearHabit {
  habit: Habit;
  /** Jours complets. */
  done: number;
  /** Tenu sur prévu ; `null` si rien n'était prévu. */
  pct: number | null;
  /** Somme saisie sur l'année pour une quantité (« 3 120 pages »). */
  total: { value: number; unit: string } | null;
}

export interface YearDay {
  key: string;
  /** Part tenue, `null` si rien n'était prévu. */
  ratio: number | null;
  future: boolean;
}

export interface YearRecap {
  year: number;
  done: number;
  /** Jours avec au moins une habitude faite. */
  activeDays: number;
  /** Jours où tout ce qui était prévu a été fait. */
  perfectDays: number;
  months: { pct: number | null; days: YearDay[] }[];
  /** De la plus faite à la moins faite. */
  habits: YearHabit[];
  longest: { habit: Habit; streak: number } | null;
  /** Rang du mois le mieux tenu ; `null` s'il n'y a pas deux mois à comparer. */
  bestMonth: number | null;
  badges: number;
}

const share = (done: number, expected: number) =>
  expected === 0 ? null : Math.round((done / expected) * 100);

/** Les années dont il reste une trace, de la plus ancienne à celle en cours. */
export function recapYears(habits: readonly Habit[], logs: readonly HabitLog[], today: Date): number[] {
  const known = new Set(habits.map((h) => h.id));
  const current = today.getFullYear();
  let first = current;
  for (const log of logs) if (known.has(log.habitId)) first = Math.min(first, Number(log.date.slice(0, 4)));
  return Array.from({ length: current - first + 1 }, (_, i) => first + i);
}

/** `null` : rien n'a été fait cette année-là. */
export function buildYearRecap(
  habits: readonly Habit[],
  logsByHabit: ReadonlyMap<string, Map<string, HabitLog>>,
  badges: readonly EarnedBadge[],
  year: number,
  today: Date,
): YearRecap | null {
  const start = startOfYear(new Date(year, 0, 1));
  const end = endOfYear(start);
  const todayKey = dayKey(today);
  const rows = habits.map((habit) => ({
    ...judge(habit, logsByHabit.get(habit.id)),
    count: 0,
  }));

  let done = 0;
  let activeDays = 0;
  let perfectDays = 0;
  const months = Array.from({ length: 12 }, () => ({ days: [] as YearDay[] }));

  for (let date = start; date <= end; date = addDays(date, 1)) {
    const key = dayKey(date);
    const month = months[date.getMonth()]!;
    if (key > todayKey) {
      month.days.push({ key, ratio: null, future: true });
      continue;
    }
    let kept = 0;
    let planned = 0;
    let any = false;
    for (const row of rows) {
      const complete = row.done(key);
      if (complete) {
        row.count++;
        done++;
        any = true;
      }
      if (!row.expected(date, key)) continue;
      // La journée en cours n'est pas finie : elle ne compte que ce qui y est fait.
      if (key === todayKey) continue;
      planned++;
      if (complete) {
        kept++;
      }
    }
    if (any) activeDays++;
    if (planned > 0 && kept === planned && key !== todayKey) perfectDays++;
    month.days.push({ key, ratio: share(kept, planned), future: false });
  }
  if (done === 0) return null;

  const from = dayKey(start);
  const to = dayKey(end);
  const asOf = end < today ? end : today;
  let longest: YearRecap['longest'] = null;
  const list = rows.flatMap<YearHabit>(({ habit, count }) => {
    if (count === 0) return [];
    const logs = [...logsByHabit.get(habit.id)!.values()].filter((l) => l.date >= from && l.date <= to);
    const { best } = scanStreaks(habit, logs, asOf);
    if (best > (longest?.streak ?? 1)) longest = { habit, streak: best };
    const tracking = trackingOf(habit);
    const yearEnd = end < today ? addDays(startOfDay(end), 1) : startOfDay(today);
    const r = regularity(habit, logsByHabit.get(habit.id), yearEnd, differenceInCalendarDays(yearEnd, start));
    const value = logs.filter(l => l.date <= todayKey).reduce((sum, l) => sum + (l.value ?? 0), 0);
    return {
      habit,
      done: count,
      pct: r.pct,
      total: tracking.type === 'QUANTITY' ? { value: Math.round(value * 100) / 100, unit: tracking.unit } : null,
    };
  });

  const rates = months.map((_, index) => {
    const from = addMonths(start, index);
    const until = addMonths(from, 1) < today ? addMonths(from, 1) : startOfDay(today);
    const days = differenceInCalendarDays(until, from);
    if (days <= 0) return null;
    let done = 0, expected = 0;
    for (const habit of habits) {
      const r = regularity(habit, logsByHabit.get(habit.id), until, days);
      done += r.done; expected += r.expected;
    }
    return share(done, expected);
  });
  const known = rates.filter((r) => r !== null);
  const top = Math.max(...known);
  return {
    year,
    done,
    activeDays,
    perfectDays,
    months: months.map((m, i) => ({ pct: rates[i]!, days: m.days })),
    habits: list.sort((a, b) => b.done - a.done),
    longest,
    bestMonth: known.length >= 2 && known.some((r) => r !== top) ? rates.indexOf(top) : null,
    badges: badges.filter((b) => parseISO(b.earnedAt).getFullYear() === year).length,
  };
}

/** Année à proposer sur l'accueil : celle qui finit, puis celle qui vient de finir. */
export function yearToOffer(today: Date): number | null {
  const month = today.getMonth();
  if (month === 11 && today.getDate() >= 20) return today.getFullYear();
  return month === 0 && today.getDate() <= 15 ? today.getFullYear() - 1 : null;
}

/** En dessous, il n'y a pas encore d'année à raconter. */
export const YEAR_OFFER_MIN_DAYS = 30;
