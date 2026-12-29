import type { Intervals, TrackingType } from '../db/types.ts';
import { formatNumber } from './tracking.ts';

/**
 * Durée d'une session, en pur. Deux règles :
 * - le chronomètre vise ce qui RESTE à faire dans la journée, pas l'objectif entier :
 *   30 min le matin, puis 30 min le soir pour une heure ;
 * - avec des intervalles, seul l'effort compte : le repos fait durer la session, jamais
 *   le total.
 */

type Timed = Extract<TrackingType, { type: 'QUANTITY' }>;

export const isTimer = (t: TrackingType): t is Timed => t.type === 'QUANTITY' && t.inputMode === 'timer';

export const unitMs = (unit: string): number => (unit === 's' ? 1_000 : 60_000);

/** Effort à fournir pendant cette session. L'objectif déjà atteint, une session de plus
 *  repart pour un tour entier. */
export function sessionGoalMs(t: Timed, recorded = 0): number {
  const left = t.target - recorded;
  // Un reste de moins d'une unité s'arrondirait à zéro : le jour ne se terminerait jamais.
  return (recorded > 0 && left > 0 ? Math.ceil(Number(left.toFixed(6))) : t.target) * unitMs(t.unit);
}

/** Effort contenu dans ce temps écoulé. */
export function effortMs(plan: Intervals | undefined, elapsed: number): number {
  if (!plan) return elapsed;
  const work = plan.work * 1_000;
  const cycle = work + plan.rest * 1_000;
  return Math.floor(elapsed / cycle) * work + Math.min(work, elapsed % cycle);
}

/** Temps au bout duquel la session s'arrête d'elle-même, repos compris (sauf le dernier). */
export function timerLimitMs(t: Timed, recorded = 0): number {
  const goal = sessionGoalMs(t, recorded);
  if (!t.intervals) return goal;
  const { work, rest } = t.intervals;
  return goal + (Math.ceil(goal / (work * 1_000)) - 1) * rest * 1_000;
}

export interface Phase {
  kind: 'work' | 'rest';
  /** Rang de la phase dans la session : change à chaque passage effort / repos. */
  index: number;
  round: number;
  rounds: number;
  leftMs: number;
}

/** Où en est une session à intervalles ; `null` pour un chronomètre simple. */
export function phaseAt(t: TrackingType, recorded: number, elapsed: number): Phase | null {
  if (!isTimer(t) || !t.intervals) return null;
  const work = t.intervals.work * 1_000;
  const cycle = work + t.intervals.rest * 1_000;
  const limit = timerLimitMs(t, recorded);
  const at = Math.min(elapsed, limit - 1);
  const round = Math.floor(at / cycle);
  const inCycle = at - round * cycle;
  const resting = inCycle >= work;
  const end = resting ? (round + 1) * cycle : Math.min(limit, round * cycle + work);
  return {
    kind: resting ? 'rest' : 'work',
    index: round * 2 + (resting ? 1 : 0),
    round: round + 1,
    rounds: Math.ceil(sessionGoalMs(t, recorded) / work),
    leftMs: Math.max(0, end - elapsed),
  };
}

/** « 45 s », « 5 min », « 1 min 30 ». */
export function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${formatNumber(seconds)} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m} min ${String(s).padStart(2, '0')}` : `${m} min`;
}

/** « 5 fois 5 min d’effort, 1 min de repos ». */
export function describeIntervals(t: TrackingType): string {
  if (!isTimer(t) || !t.intervals) return '';
  const { work, rest } = t.intervals;
  return `${formatNumber(roundsOf(t, t.intervals))} fois ${formatSeconds(work)} d’effort, ${formatSeconds(rest)} de repos`;
}

export const roundsOf = (t: Timed, plan: Intervals): number =>
  Math.max(1, Math.round((t.target * unitMs(t.unit)) / (plan.work * 1_000)));

/** « Encore 30 min pour aujourd’hui », la session en cours comprise. */
export function dayLine(t: Timed, recorded: number): string {
  const unit = t.unit === 's' ? 's' : 'min';
  if (recorded <= 0) return `Objectif du jour : ${formatNumber(t.target)} ${unit}`;
  if (recorded >= t.target) return 'Objectif du jour déjà atteint : cette session s’ajoute.';
  return `Déjà ${formatNumber(recorded)} ${unit} aujourd’hui, sur ${formatNumber(t.target)}`;
}

