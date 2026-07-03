import type { Habit, HabitLog, TrackingType } from '../db/types.ts';

/**
 * Logique pure du suivi quantitatif / chronomètre. Aucune dépendance React ni
 * Dexie — testable séparément (cf. conventions CLAUDE.md).
 */

/** Fréquence non définie sur d'anciennes habitudes (avant l'ajout de ce champ) :
 *  on retombe sur BOOLEAN, le comportement historique. */
export function trackingOf(habit: Habit): Habit['tracking'] {
  return habit.tracking ?? { type: 'BOOLEAN' };
}

/**
 * Un jour compte-t-il pour le streak ? Seule source de vérité pour cette
 * question — utilisée par streaks.ts, heatmap, stats et badges.
 * - BOOLEAN  : le log existe.
 * - QUANTITY : le log existe ET sa valeur atteint l'objectif (`target`).
 */
export function isDayComplete(habit: Habit, log: HabitLog | undefined): boolean {
  if (!log) return false;
  const tracking = trackingOf(habit);
  if (tracking.type === 'BOOLEAN') return true;
  return (log.value ?? 0) >= tracking.target;
}

/** Formate une valeur quantitative pour l'affichage, ex. « 1.5 L », « 30 pages ». */
export function formatValue(habit: Habit, value: number): string {
  const tracking = trackingOf(habit);
  if (tracking.type !== 'QUANTITY') return String(value);
  const rounded = Math.round(value * 100) / 100;
  return `${rounded} ${tracking.unit}`;
}

/** Résumé « valeur / objectif », ex. « 1.5 / 2 L ». */
export function formatProgress(habit: Habit, value: number): string {
  const tracking = trackingOf(habit);
  if (tracking.type !== 'QUANTITY') return '';
  const rounded = Math.round(value * 100) / 100;
  return `${rounded} / ${tracking.target} ${tracking.unit}`;
}

/* ── Chronomètre ──
 * L'objectif d'un chrono se définit en minutes (`unit: 'min'`) OU en secondes
 * (`unit: 's'`) : même mécanique, seule l'échelle change. Les deux helpers
 * ci-dessous sont la seule source de vérité de cette conversion. */

/** Durée cible d'un chronomètre en millisecondes. */
export function timerTargetMs(tracking: Extract<TrackingType, { type: 'QUANTITY' }>): number {
  return tracking.target * (tracking.unit === 's' ? 1_000 : 60_000);
}

/** Valeur à cumuler à l'arrêt du chrono, dans l'unité de l'habitude ('s' ou
 *  'min'), arrondie ; 0 mini pour éviter tout négatif lié à l'horloge locale. */
export function computeElapsedValue(unit: string, startedAt: string, now: Date): number {
  const ms = Math.max(0, now.getTime() - new Date(startedAt).getTime());
  return Math.round(unit === 's' ? ms / 1_000 : ms / 60_000);
}
