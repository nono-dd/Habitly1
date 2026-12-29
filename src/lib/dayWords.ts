import type { Habit, HabitLog } from '../db/types.ts';
import type { DayState } from './dayState.ts';
import { quotaOf } from './frequency.ts';
import { frequencyOn } from './streaks.ts';
import { formatNumber, targetOf, unitFor } from './tracking.ts';
import { describeIntervals } from './timer.ts';
import { trackingOn } from './versions.ts';

/** Ce qu'un jour montre dans un calendrier : quatre apparences, pas une de plus. */
export type DayLook = 'done' | 'not' | 'skipped' | 'none';

export function dayLook(state: DayState): DayLook {
  switch (state) {
    case 'done':
      return 'done';
    case 'missed':
    case 'partial':
    case 'frozen':
      return 'not';
    case 'paused':
      return 'skipped';
    default:
      return 'none';
  }
}

/** Le jour en mots, du même vocabulaire partout (historique, calendrier, lecteur d'écran). */
export function dayVerdict(state: DayState, quota: boolean): string {
  switch (state) {
    case 'done':
      return 'Réalisée';
    case 'missed':
    case 'partial':
      return 'Non réalisée';
    case 'frozen':
      return 'Non réalisée, série gardée par un gel';
    case 'paused':
      return 'Ignorée';
    case 'todo':
      return 'À faire';
    case 'future':
      return 'À venir';
    case 'unknown':
      return 'Historique incomplet';
    case 'rest':
      return quota ? 'Pas ce jour-là' : 'Pas prévue';
  }
}

export const hasQuotaOn = (habit: Habit, date: Date): boolean => quotaOf(frequencyOn(date, habit)) !== null;

/** « Quantité, 20 pages » : ce qui valide une journée. */
export function describeTracking({ tracking: t }: Pick<Habit, 'tracking'>): string {
  if (!t || t.type === 'BOOLEAN') return 'Fait / non fait';
  if (t.type === 'CHECKLIST') return `Étapes, ${t.items.length} à cocher`;
  if (t.type === 'QUANTITY' && t.intervals) return `Intervalles, ${describeIntervals(t)}`;
  return `${t.inputMode === 'timer' ? 'Durée' : 'Quantité'}, ${formatNumber(t.target)} ${unitFor(t.target, t.unit)}`;
}

/** « 12/20 pages » avec la cible de ce jour-là ; vide pour « fait / non fait ». */
export function dayTotalOn(habit: Habit, key: string, log: HabitLog | undefined): string {
  const tracking = trackingOn(habit, key);
  if (tracking.type === 'BOOLEAN') return '';
  const target = targetOf(tracking, log);
  const unit = tracking.type === 'QUANTITY' ? unitFor(target, tracking.unit) : target >= 2 ? 'étapes' : 'étape';
  return `${formatNumber(log?.value ?? 0)}/${formatNumber(target)} ${unit}`;
}
