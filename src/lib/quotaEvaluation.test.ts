import { describe, expect, it } from 'vitest';
import { evaluateQuota, type QuotaDay } from './quotaEvaluation.ts';

const date = (key: string) => new Date(`${key}T12:00:00`);
const week = { period: 'week', times: 3 } as const;
function weekly(eligible: number, complete: number, asOf = '2026-08-17', excludedComplete = false) {
  // Mon 10 August through Sun 16 August; exclusions are the last days.
  return evaluateQuota(week, date('2026-08-13'), date(asOf), (key) => {
    const index = Number(key.slice(-2)) - 10;
    return { eligible: index < eligible, complete: index < complete || (excludedComplete && index >= eligible) };
  });
}

describe('P-05 quotas adjusted by actual civil coverage', () => {
  it.each([[7, 3], [6, 3], [5, 2], [4, 2], [3, 1], [2, 1], [1, 0], [0, 0]])(
    '%i eligible days out of 7 adjust quota to %i', (eligible, expected) => {
      expect(weekly(eligible, 0)).toMatchObject({ initialQuota: 3, eligibleDays: eligible, adjustedQuota: expected });
    },
  );
  it('AT-10: extra days are activity bonuses, not extra regularity', () => {
    expect(weekly(7, 5)).toMatchObject({ credited: 3, eligibleBonuses: 2, regularity: 100 });
  });
  it('AT-13/23/27: an omission stays eligible; interruptions reduce quota only proportionally', () => {
    expect(weekly(7, 2)).toMatchObject({ adjustedQuota: 3, credited: 2, regularity: 200 / 3 });
    expect(weekly(6, 2)).toMatchObject({ adjustedQuota: 3, credited: 2, regularity: 200 / 3 });
    expect(weekly(5, 2)).toMatchObject({ adjustedQuota: 2, credited: 2, regularity: 100 });
  });
  it('AT-25: an already satisfied initial quota remains intact despite an interruption', () => {
    expect(weekly(3, 3)).toMatchObject({ adjustedQuota: 3, credited: 3, regularity: 100 });
  });
  it('AT-24: a neutral period retains all known activity, including excluded days', () => {
    expect(weekly(1, 1, '2026-08-17', true)).toMatchObject({
      adjustedQuota: 0, credited: 0, eligibleBonuses: 1, excludedBonuses: 6, regularity: null,
    });
  });
  it('P-02: activity on an excluded day does not count towards the quota', () => {
    expect(weekly(5, 1, '2026-08-17', true)).toMatchObject({
      adjustedQuota: 2, credited: 1, eligibleBonuses: 0, excludedBonuses: 2, regularity: 50,
    });
  });
  it('AT-11/28: an open period is provisional, including its last day; ignores future logs', () => {
    expect(weekly(7, 7, '2026-08-11')).toMatchObject({ closed: false, credited: 2, regularity: null });
    expect(weekly(5, 2, '2026-08-16')).toMatchObject({ closed: false, adjustedQuota: 2, regularity: null });
    expect(weekly(5, 2)).toMatchObject({ closed: true, adjustedQuota: 2, regularity: 100 });
  });
  it.each([
    ['2026-02-15', '2026-03-01', 28], ['2028-02-15', '2028-03-01', 29],
    ['2026-04-15', '2026-05-01', 30], ['2026-03-15', '2026-04-01', 31],
  ] as const)('AT-36: month %s is capped at its %i civil days', (month, after, length) => {
    expect(evaluateQuota({ period: 'month', times: 30 }, date(month), date(after), () => ({ eligible: true, complete: true })))
      .toMatchObject({ civilDays: length, initialQuota: Math.min(30, length), configuredQuota: 30, regularity: 100 });
  });
  it('AT-37/38: civil cap precedes prorating, never lowers the quota for an omission', () => {
    const month = { period: 'month', times: 31 } as const;
    const read = (pause: boolean) => (key: string): QuotaDay => ({
      eligible: !pause || key !== '2026-02-28', complete: key !== '2026-02-28',
    });
    const evaluate = (pause: boolean) => evaluateQuota(month, date('2026-02-10'), date('2026-03-01'), read(pause));
    expect(evaluate(true)).toMatchObject({ initialQuota: 28, adjustedQuota: 27, credited: 27, regularity: 100 });
    expect(evaluate(false)).toMatchObject({ initialQuota: 28, adjustedQuota: 28, credited: 27, regularity: 2700 / 28 });
  });
  it('AT-26: half rounds up, not down', () => {
    const result = evaluateQuota({ period: 'month', times: 1 }, date('2026-04-15'), date('2026-05-01'), (key) => ({
      eligible: Number(key.slice(-2)) <= 15, complete: false,
    }));
    expect(result.adjustedQuota).toBe(1);
  });
  it('P-07: unknown historical eligibility/results prevent a claimed final percentage', () => {
    const result = evaluateQuota(week, date('2026-08-11'), date('2026-08-17'), (key) => ({
      eligible: key === '2026-08-10' ? null : true, complete: key === '2026-08-11' ? null : false,
    }));
    expect(result).toMatchObject({ unknownEligibilityDays: 1, unknownEligibleResults: 1, adjustedQuota: null, regularity: null });
  });
  it('rejects invalid weekly quotas instead of silently changing them', () => {
    expect(() => evaluateQuota({ period: 'week', times: 8 }, date('2026-08-13'), date('2026-08-17'), () => ({ eligible: true, complete: false }))).toThrow(RangeError);
  });
});
