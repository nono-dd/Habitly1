import type { Habit } from '../db/types.ts';
import type { DonePlace } from '../hooks/useDonePlace.ts';
import { MOMENT_LABELS, momentOf, type Moment } from './moments.ts';
import { timerState } from './tracking.ts';

type Row = { h: Habit; done: boolean; q: unknown };
type Group<T> = { key: string; label?: string; rows: T[] };

/** Ne filtre jamais les compteurs. Les quotas et sessions ouvertes restent utiles
 * même après une réalisation du jour ; ne pas les masquer ni les déplacer. */
export function todayHabitGroups<T extends Row>(rows: readonly T[], place: DonePlace, moments: boolean, reveal: boolean) {
  const settled = (r: T) => r.done && !r.q && timerState(r.h) === 'idle';
  const done = rows.filter(settled);
  const available = place === 'inPlace' ? [...rows] : rows.filter(r => !settled(r));
  const groups: Group<T>[] = moments
    ? (Object.keys(MOMENT_LABELS) as Moment[]).map(moment => ({ key: moment, label: MOMENT_LABELS[moment], rows: available.filter(r => momentOf(r.h) === moment) })).filter(g => g.rows.length)
    : [{ key: 'all', rows: available }];
  if (done.length && (place === 'bottom' || (place === 'hidden' && reveal))) groups.push({ key: 'done', label: 'Réalisées aujourd’hui', rows: done });
  return { groups, hiddenCount: place === 'hidden' ? done.length : 0 };
}
