import { startOfDay, startOfWeek, addDays, parseISO, differenceInCalendarDays } from 'date-fns';
import type { Goal, GoalPriority, GoalTracking, Milestone, Measurement, Habit, HabitLog } from '../db/types.ts';
import { isExpectedDay } from './streaks.ts';
import { isDayComplete } from './tracking.ts';
import { dayKey } from './frequency.ts';

/**
 * PHASE 5 — calcul de progression des objectifs (cf. plan). Fonctions pures,
 * aucune dépendance React ni Dexie, testées séparément. Comme les streaks, la
 * progression n'est jamais stockée : toujours recalculée depuis les jalons/
 * mesures/logs d'habitude sous-jacents.
 */

/** Rang de tri des priorités (haute d'abord). Sert aussi de repère unique pour
 *  toute UI qui doit ordonner par priorité. */
export const PRIORITY_RANK: Record<GoalPriority, number> = { high: 0, medium: 1, low: 2 };

/** Couleur associée à chaque priorité (palette du design : rose / ambre / vert). */
export const PRIORITY_COLOR: Record<GoalPriority, string> = {
  high: '#E0709A',
  medium: '#E0A458',
  low: '#5CC8A8',
};

/** Tri stable : priorité (haute → basse) puis date de création. */
export function sortGoalsByPriority(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => {
    const ra = PRIORITY_RANK[a.priority];
    const rb = PRIORITY_RANK[b.priority];
    if (ra !== rb) return ra - rb;
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
  });
}

/** % de jalons cochés. 0 si aucun jalon (un objectif tout juste créé ne doit pas
 *  afficher 100%, ce serait trompeur). */
export function milestoneProgress(milestones: Milestone[]): number {
  if (milestones.length === 0) return 0;
  const done = milestones.filter((m) => m.done).length;
  return Math.round((done / milestones.length) * 100);
}

/**
 * Ratio (dernière mesure − startValue) / (targetValue − startValue), clampé
 * [0,100]. La formule est symétrique : elle fonctionne aussi bien pour un
 * objectif "ascendant" (ex. épargne 0→1000) que "descendant" (ex. poids 80→70),
 * car le dénominateur et le numérateur changent de signe ensemble.
 * - Aucune mesure : 0.
 * - `targetValue === startValue` : 100 si au moins une mesure existe (le seuil
 *   est atteint dès qu'on a une valeur), 0 sinon — évite une division par zéro.
 * - "Dernière mesure" = la plus récente par `date`, puis par `createdAt` en cas
 *   d'égalité (plusieurs relevés le même jour) — jamais l'ordre d'insertion brut.
 */
export function quantitativeProgress(
  tracking: Extract<GoalTracking, { type: 'QUANTITATIVE' }>,
  measurements: Measurement[],
): number {
  if (measurements.length === 0) return 0;
  const latest = [...measurements].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
  })[measurements.length - 1]!;

  const { startValue, targetValue } = tracking;
  if (targetValue === startValue) return 100;

  const ratio = (latest.value - startValue) / (targetValue - startValue);
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
}

/**
 * Taux de complétion de l'habitude liée sur [goal.startDate, min(today,
 * goal.targetDate)] (bornes incluses) — réutilise `isExpectedDay`/`isDayComplete`
 * tels quels, pas de duplication de la logique de fréquence/streak.
 * `habit` peut être `undefined` (habitude archivée entre-temps) : renvoie 0 sans
 * jamais lever, à l'appelant de distinguer ce cas pour l'affichage.
 */
export function qualitativeProgress(
  bounds: Pick<Goal, 'startDate' | 'targetDate'>,
  habit: Habit | undefined,
  logs: HabitLog[],
  today: Date,
): number {
  if (!habit) return 0;
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const start = startOfDay(parseISO(bounds.startDate));
  const end = startOfDay(
    parseISO(bounds.targetDate) < startOfDay(today) ? bounds.targetDate : dayKey(today),
  );
  if (start.getTime() > end.getTime()) return 0;

  let expected = 0;
  let done = 0;
  for (let d = start; d.getTime() <= end.getTime(); d = addDays(d, 1)) {
    if (!isExpectedDay(d, habit)) continue;
    expected++;
    if (isDayComplete(habit, byDate.get(dayKey(d)))) done++;
  }
  return expected === 0 ? 0 : Math.round((done / expected) * 100);
}

export interface WeeklyQualitativePoint {
  /** yyyy-MM-dd, lundi de la semaine. */
  weekStart: string;
  pct: number;
}

/**
 * Points hebdomadaires du taux de complétion de l'habitude liée, sur la fenêtre
 * de l'objectif — alimente le graphique d'évolution QUALITATIVE. Une courbe
 * quotidienne serait peu lisible (`isDayComplete` est binaire, donc un signal
 * carré) ; l'agrégation par semaine lisse ça, façon `weeklyCompletion` (cf.
 * `src/lib/stats.ts`) mais bornée par l'objectif plutôt qu'une fenêtre glissante.
 */
export function qualitativeWeeklySeries(
  bounds: Pick<Goal, 'startDate' | 'targetDate'>,
  habit: Habit,
  logs: HabitLog[],
  today: Date,
): WeeklyQualitativePoint[] {
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const start = startOfDay(parseISO(bounds.startDate));
  const targetEnd = startOfDay(parseISO(bounds.targetDate));
  const end = targetEnd < startOfDay(today) ? targetEnd : startOfDay(today);
  if (start.getTime() > end.getTime()) return [];

  const points: WeeklyQualitativePoint[] = [];
  let weekStart = startOfWeek(start, { weekStartsOn: 1 });
  while (weekStart.getTime() <= end.getTime()) {
    let expected = 0;
    let done = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(weekStart, i);
      if (d.getTime() < start.getTime() || d.getTime() > end.getTime()) continue;
      if (!isExpectedDay(d, habit)) continue;
      expected++;
      if (isDayComplete(habit, byDate.get(dayKey(d)))) done++;
    }
    points.push({ weekStart: dayKey(weekStart), pct: expected === 0 ? 0 : Math.round((done / expected) * 100) });
    weekStart = addDays(weekStart, 7);
  }
  return points;
}

export interface GoalProgressContext {
  milestones: Milestone[];
  measurements: Measurement[];
  habit: Habit | undefined;
  habitLogs: HabitLog[];
  today: Date;
}

/** Point d'entrée unique : dispatch selon `goal.tracking.type`. */
export function goalProgress(goal: Goal, ctx: GoalProgressContext): number {
  switch (goal.tracking.type) {
    case 'MILESTONES':
      return milestoneProgress(ctx.milestones);
    case 'QUANTITATIVE':
      return quantitativeProgress(goal.tracking, ctx.measurements);
    case 'QUALITATIVE':
      return qualitativeProgress(goal, ctx.habit, ctx.habitLogs, ctx.today);
  }
}

/** Jours restants avant `targetDate`. Peut être négatif (dépassée) — pas de
 *  clamp, à l'appelant de décider de l'affichage "en retard" à partir du signe. */
export function daysRemaining(goal: Goal, today: Date): number {
  return differenceInCalendarDays(parseISO(goal.targetDate), startOfDay(today));
}

/** Premier jalon non fait, trié par `order` croissant. `undefined` si aucun
 *  jalon ou si tous sont faits. */
export function nextMilestone(milestones: Milestone[]): Milestone | undefined {
  return [...milestones].sort((a, b) => a.order - b.order).find((m) => !m.done);
}
