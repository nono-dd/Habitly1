import { startOfDay, startOfWeek, addDays, subDays } from 'date-fns';
import type { Habit, HabitLog, EarnedBadge } from '../db/types.ts';
import { expectedDays, firstCountedDay } from './streaks.ts';
import { isDayComplete } from './tracking.ts';
import { dayKey } from './frequency.ts';

/**
 * Récap hebdomadaire (carte de l'accueil) : bilan de la SEMAINE ÉCOULÉE
 * (lundi → dimanche précédant la semaine courante), affiché jusqu'à ce que
 * l'utilisateur le masque. Pur, testable — la persistance du « masqué »
 * (localStorage) vit dans src/hooks/useWeeklyRecap.ts.
 */

export interface WeeklyRecap {
  /** Clé de la semaine COURANTE (lundi, yyyy-MM-dd) — sert au masquage : un
   *  récap masqué le reste toute la semaine, le suivant réapparaît. */
  weekKey: string;
  /** Bornes de la semaine récapitulée (lundi et dimanche, yyyy-MM-dd). */
  startKey: string;
  endKey: string;
  expected: number;
  done: number;
  pct: number;
  /** Écart en points vs la semaine d'avant, ou null si aucune donnée à comparer. */
  deltaPct: number | null;
  /** Habitude au meilleur taux (départage : la première de la liste). */
  bestHabit: { name: string; pct: number } | null;
  /** Badges gagnés pendant la semaine récapitulée. */
  badgesEarned: number;
}

/** Lundi de la semaine de `ref`, en clé yyyy-MM-dd. */
export function currentWeekKey(ref: Date): string {
  return dayKey(startOfWeek(startOfDay(ref), { weekStartsOn: 1 }));
}

interface WeekTotals {
  expected: number;
  done: number;
  perHabit: { habit: Habit; expected: number; done: number }[];
}

function weekTotals(
  habits: Habit[],
  byHabitAndDate: Map<string, Map<string, HabitLog>>,
  weekStart: Date,
): WeekTotals {
  const totals: WeekTotals = { expected: 0, done: 0, perHabit: [] };
  for (const habit of habits) {
    // Une habitude née en cours de semaine ne « manque » pas les jours d'avant.
    const byDate = byHabitAndDate.get(habit.id);
    const first = firstCountedDay(habit, byDate?.values());
    const isExpected = expectedDays(habit, byDate);
    let expected = 0;
    let done = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      if (dayKey(d) < first || !isExpected(d)) continue;
      expected++;
      if (isDayComplete(habit, byDate?.get(dayKey(d)))) done++;
    }
    totals.expected += expected;
    totals.done += done;
    totals.perHabit.push({ habit, expected, done });
  }
  return totals;
}

const pctOf = (done: number, expected: number) => Math.round((done / expected) * 100);

/** Construit le récap de la semaine écoulée, ou null s'il n'y a rien à raconter
 *  (aucun jour attendu la semaine dernière — app toute neuve, tout archivé…). */
export function buildWeeklyRecap(
  habits: Habit[],
  logs: HabitLog[],
  badges: EarnedBadge[],
  ref: Date,
): WeeklyRecap | null {
  const thisWeekStart = startOfWeek(startOfDay(ref), { weekStartsOn: 1 });
  const lastWeekStart = subDays(thisWeekStart, 7);

  const byHabitAndDate = new Map<string, Map<string, HabitLog>>();
  for (const log of logs) {
    let byDate = byHabitAndDate.get(log.habitId);
    if (!byDate) {
      byDate = new Map();
      byHabitAndDate.set(log.habitId, byDate);
    }
    byDate.set(log.date, log);
  }

  const last = weekTotals(habits, byHabitAndDate, lastWeekStart);
  if (last.expected === 0) return null;

  const prev = weekTotals(habits, byHabitAndDate, subDays(lastWeekStart, 7));
  const pct = pctOf(last.done, last.expected);

  let bestHabit: WeeklyRecap['bestHabit'] = null;
  for (const { habit, expected, done } of last.perHabit) {
    if (expected === 0) continue;
    const habitPct = pctOf(done, expected);
    if (!bestHabit || habitPct > bestHabit.pct) bestHabit = { name: habit.name, pct: habitPct };
  }

  const startKey = dayKey(lastWeekStart);
  const endKey = dayKey(addDays(lastWeekStart, 6));
  // `earnedAt` est un ISO complet : la comparaison lexicale sur les 10 premiers
  // caractères (yyyy-MM-dd) suffit pour le fenêtrage par jour.
  const badgesEarned = badges.filter((b) => {
    const day = b.earnedAt.slice(0, 10);
    return day >= startKey && day <= endKey;
  }).length;

  return {
    weekKey: dayKey(thisWeekStart),
    startKey,
    endKey,
    expected: last.expected,
    done: last.done,
    pct,
    deltaPct: prev.expected === 0 ? null : pct - pctOf(prev.done, prev.expected),
    bestHabit,
    badgesEarned,
  };
}

/** Le récap doit-il s'afficher ? (existe et pas masqué pour la semaine courante) */
export function shouldShowWeeklyRecap(
  recap: WeeklyRecap | null,
  dismissedWeekKey: string | null,
): recap is WeeklyRecap {
  return recap !== null && dismissedWeekKey !== recap.weekKey;
}
