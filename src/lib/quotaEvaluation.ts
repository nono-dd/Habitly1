import { addDays, addMonths, startOfMonth, startOfWeek } from 'date-fns';
import { dayKey, type Quota } from './frequency.ts';

/** P-02/P-05/S01. The caller supplies dated historical facts, never an inferred
 * past configuration. A null value means that the fact cannot be reconstructed. */
export interface QuotaDay {
  eligible: boolean | null;
  complete: boolean | null;
}

export interface QuotaEvaluation {
  start: string;
  endExclusive: string;
  closed: boolean;
  configuredQuota: number;
  civilDays: number;
  initialQuota: number;
  /** Known eligible days (including planned future days in an open period). */
  eligibleDays: number;
  unknownEligibilityDays: number;
  /** Unknown outcomes on elapsed/current days only, partitioned by eligibility. */
  unknownEligibleResults: number;
  unknownActivityDays: number;
  /** null if the facts needed for an evaluation are missing; 0 means neutralized. */
  adjustedQuota: number | null;
  eligibleCompleted: number;
  credited: number | null;
  eligibleBonuses: number | null;
  excludedBonuses: number;
  /** A final, unrounded percentage only for a closed, evaluable period. */
  regularity: number | null;
}

/** Evaluate one entire local civil week (Monday-Sunday) or month. The data
 * provider must use the same configuration throughout the period. A historical
 * mid-period frequency change is not resolved here, and must be reported as
 * unknown by the caller until an explicit transition rule exists. */
export function evaluateQuota(
  quota: Quota,
  date: Date,
  today: Date,
  readDay: (key: string) => QuotaDay,
): QuotaEvaluation {
  const maximum = quota.period === 'week' ? 7 : 31;
  if (!Number.isInteger(quota.times) || quota.times < 1 || quota.times > maximum) {
    throw new RangeError('Invalid configured quota');
  }
  if (!Number.isFinite(date.getTime()) || !Number.isFinite(today.getTime())) {
    throw new RangeError('Invalid civil date');
  }
  const first = quota.period === 'week' ? startOfWeek(date, { weekStartsOn: 1 }) : startOfMonth(date);
  const next = quota.period === 'week' ? addDays(first, 7) : addMonths(first, 1);
  const todayKey = dayKey(today);
  let civilDays = 0;
  let eligibleDays = 0;
  let unknownEligibilityDays = 0;
  let unknownEligibleResults = 0;
  let unknownActivityDays = 0;
  let eligibleCompleted = 0;
  let excludedBonuses = 0;

  for (let d = first; d < next; d = addDays(d, 1)) {
    civilDays++;
    const key = dayKey(d);
    const fact = readDay(key);
    if (fact.eligible === true) eligibleDays++;
    else if (fact.eligible === null) unknownEligibilityDays++;
    // Even if a future log was imported, it must not advance today's progress.
    if (key > todayKey) continue;
    if (fact.complete === null) {
      unknownActivityDays++;
      if (fact.eligible === true) unknownEligibleResults++;
    } else if (fact.complete) {
      if (fact.eligible === true) eligibleCompleted++;
      else if (fact.eligible === false) excludedBonuses++;
    }
  }

  const initialQuota = Math.min(quota.times, civilDays);
  const closed = dayKey(next) <= todayKey;
  const adjustedQuota = unknownEligibilityDays || unknownEligibleResults
    ? null
    : eligibleCompleted >= initialQuota
      ? initialQuota
      : Math.floor((2 * initialQuota * eligibleDays + civilDays) / (2 * civilDays));
  const credited = adjustedQuota === null ? null : Math.min(adjustedQuota, eligibleCompleted);
  const eligibleBonuses = adjustedQuota === null ? null : Math.max(0, eligibleCompleted - adjustedQuota);

  return {
    start: dayKey(first), endExclusive: dayKey(next), closed,
    configuredQuota: quota.times, civilDays, initialQuota, eligibleDays,
    unknownEligibilityDays, unknownEligibleResults, unknownActivityDays,
    adjustedQuota, eligibleCompleted, credited, eligibleBonuses, excludedBonuses,
    regularity: closed && adjustedQuota !== null && adjustedQuota > 0 && credited !== null
      ? 100 * credited / adjustedQuota : null,
  };
}
