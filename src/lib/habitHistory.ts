import { parseISO } from 'date-fns';
import type { Frequency, Habit, HabitLog, PastFrequency, Pause, TrackingType } from '../db/types.ts';
import { dayKey, quotaOf } from './frequency.ts';
import { addPause, nextDayKey } from './pauses.ts';
import { currentTarget } from './tracking.ts';

/**
 * Modifier une habitude ne réécrit pas son passé (pur). Les règles
 * ci-dessous sont partagées par les habitudes publiques et privées ; seule
 * l'écriture diffère (la seconde est chiffrée).
 */

/** Forme comparable d'une fréquence : l'ordre de sélection des jours ne compte pas. */
function frequencyKey(f: Frequency): string {
  if (f.type === 'DAILY') return 'DAILY';
  if (f.type === 'EVERY_N_DAYS') return `n${f.every}@${f.from}`;
  const quota = quotaOf(f);
  if (quota) return `${quota.period}${quota.times}`;
  return f.type === 'SPECIFIC_DAYS' ? [...f.days].sort().join() : '';
}

/**
 * Historique à enregistrer quand la fréquence passe à `next`, ou `undefined` si
 * rien n'est à retenir : fréquence inchangée, habitude créée aujourd'hui (elle
 * n'a pas de passé, on corrige juste sa saisie), ou déjà modifiée aujourd'hui
 * (la fréquence intermédiaire n'a couvert aucun jour).
 */
export function nextFrequencyHistory(
  habit: Pick<Habit, 'frequency' | 'frequencyHistory' | 'createdAt'>,
  next: Frequency | undefined,
  today: Date,
): PastFrequency[] | undefined {
  if (!next || frequencyKey(next) === frequencyKey(habit.frequency)) return undefined;
  const until = dayKey(today);
  const history = habit.frequencyHistory ?? [];
  if (dayKey(parseISO(habit.createdAt)) === until || history.at(-1)?.until === until) {
    return undefined;
  }
  return [...history, { frequency: habit.frequency, until }];
}

/**
 * Pauses à enregistrer quand on reprend une habitude terminée (fin retirée ou
 * repoussée), ou `undefined`. Sans elles, chaque jour depuis la fin deviendrait un
 * jour manqué.
 */
export function pausesAfterResuming(
  habit: Pick<Habit, 'endDate' | 'pauses'>,
  nextEnd: string | undefined,
  today: Date,
): Pause[] | undefined {
  const todayKey = dayKey(today);
  const { endDate } = habit;
  if (!endDate || endDate >= todayKey || (nextEnd !== undefined && nextEnd < todayKey)) return undefined;
  const from = nextDayKey(endDate);
  return from < todayKey ? addPause(habit.pauses, from, todayKey) : undefined;
}

/** Le suivi change-t-il d'une façon qui rejugerait les check-ins passés ? */
export function trackingChanged(before: TrackingType, next: TrackingType | undefined): boolean {
  return next !== undefined && JSON.stringify(next) !== JSON.stringify(before);
}

/** Cible à figer sur un check-in avant que le suivi `before` ne soit remplacé, ou
 *  `undefined` s'il porte déjà la sienne. */
export function targetToFreeze(
  log: Pick<HabitLog, 'target'>,
  before: TrackingType,
): number | undefined {
  return log.target === undefined ? currentTarget(before) : undefined;
}
