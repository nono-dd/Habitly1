import { addDays, parseISO, startOfDay } from 'date-fns';
import type { Habit, TrackingType } from '../db/types.ts';
import { dayKey } from './frequency.ts';
import { validDay } from './tasks.ts';
import { effortMs, isTimer, timerLimitMs } from './timer.ts';
import { elapsedValueFromMs, timerState } from './tracking.ts';

type Timer = Pick<Habit, 'activeTimerStartedAt' | 'timerAccumulatedMs'> & { timerDays?: Habit['timerDays'] };

export class SessionDatesUnavailable extends Error {
  constructor() {
    super('Ancienne session sans dates historiques : relève la durée, puis annule la session et saisis les durées manuellement aux dates voulues.');
  }
}

export function validSessionBank(h: Timer): boolean {
  if (h.timerDays === undefined) return !h.timerAccumulatedMs;
  const values = Object.values(h.timerDays);
  return Object.keys(h.timerDays).every(validDay) && values.every(n => Number.isSafeInteger(n) && n >= 0) &&
    values.reduce((sum, n) => sum + n, 0) === (h.timerAccumulatedMs ?? 0);
}

// Les segments sont bornés par les minuits locaux, même les jours de changement d’heure.
export function sessionDays(h: Timer, now: Date, limit = Infinity) {
  const days = { ...h.timerDays };
  const bank = h.timerAccumulatedMs ?? 0;
  const start = h.activeTimerStartedAt ? parseISO(h.activeTimerStartedAt) : now;
  if (bank && !Object.keys(days).length) days[dayKey(start)] = bank;
  let cursor = start;
  const end = Math.min(+now, +start + Math.max(0, limit - bank));
  while (+cursor < end) {
    const at = dayKey(cursor);
    const next = Math.min(end, +addDays(startOfDay(cursor), 1));
    days[at] = (days[at] ?? 0) + next - +cursor;
    cursor = new Date(next);
  }
  return days;
}

/** Jour où la session ouverte a commencé : c'est son total qu'elle complète. */
export function sessionStartDay(h: Timer): string | undefined {
  if (timerState(h) === 'idle') return undefined;
  const banked = Object.keys(h.timerDays ?? {}).sort()[0];
  return banked ?? (h.activeTimerStartedAt ? dayKey(parseISO(h.activeTimerStartedAt)) : undefined);
}

/** `recorded` : déjà enregistré le jour du départ. La session s'arrête à ce qui manquait. */
export function sessionValues(h: Timer, t: TrackingType, now: Date, recorded = 0) {
  const limit = isTimer(t) ? timerLimitMs(t, recorded) : Infinity;
  const plan = isTimer(t) ? t.intervals : undefined;
  const unit = t.type === 'QUANTITY' ? t.unit : 'min';
  let total = 0,
    credited = 0;
  // Arrondir le cumul évite de créer une minute supplémentaire à minuit.
  return Object.entries(sessionDays(h, now, limit))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, ms]) => {
      total = Math.min(limit, total + ms);
      const rounded = elapsedValueFromMs(unit, effortMs(plan, total));
      const value = rounded - credited;
      credited = rounded;
      return { at: parseISO(date), value };
    })
    .filter((row) => row.value > 0);
}
