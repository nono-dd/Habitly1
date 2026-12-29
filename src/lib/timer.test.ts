import { describe, expect, it } from 'vitest';
import type { TrackingType } from '../db/types.ts';
import { sessionValues } from './session.ts';
import { dayLine, describeIntervals, effortMs, phaseAt, roundsOf, timerLimitMs } from './timer.ts';

const MIN = 60_000;
const lire = { type: 'QUANTITY', unit: 'min', target: 60, inputMode: 'timer' } as const;
/** 5 séries de 5 min, 1 min de repos entre chaque. */
const corde = { type: 'QUANTITY', unit: 'min', target: 25, inputMode: 'timer', intervals: { work: 300, rest: 60 } } as const;

const start = new Date(2026, 7, 12, 8, 0, 0);
const after = (minutes: number) => new Date(+start + minutes * MIN);
const run = (t: TrackingType, minutes: number, recorded?: number) =>
  sessionValues({ activeTimerStartedAt: start.toISOString() }, t, after(minutes), recorded).map((r) => r.value);

describe('cumul sur la journée', () => {
  it('la session du soir ne vise que ce qui reste', () => {
    expect(timerLimitMs(lire)).toBe(60 * MIN);
    expect(timerLimitMs(lire, 30)).toBe(30 * MIN);
    expect(run(lire, 90, 30)).toEqual([30]); // oubliée : elle s'arrête à l'objectif
    expect(run(lire, 12, 30)).toEqual([12]);
  });
  it('objectif déjà atteint : une session de plus repart pour un tour', () => {
    expect(timerLimitMs(lire, 60)).toBe(60 * MIN);
    expect(run(lire, 20, 75)).toEqual([20]);
  });
  it('un reste de moins d’une minute se termine quand même', () => {
    expect(run(lire, 5, 59.7)).toEqual([1]);
  });
  it('dit ce qui est déjà fait', () => {
    expect(dayLine(lire, 0)).toBe('Objectif du jour : 60 min');
    expect(dayLine(lire, 30)).toBe('Déjà 30 min aujourd’hui, sur 60');
    expect(dayLine(lire, 60)).toMatch(/déjà atteint/);
  });
});

describe('intervalles', () => {
  it('le repos fait durer la séance, jamais le total', () => {
    expect(timerLimitMs(corde)).toBe(29 * MIN); // 5 × 5 + 4 × 1, sans repos final
    expect(effortMs(corde.intervals, 5.5 * MIN)).toBe(5 * MIN);
    expect(effortMs(corde.intervals, 7 * MIN)).toBe(6 * MIN);
    expect(run(corde, 29)).toEqual([25]);
    expect(run(corde, 300)).toEqual([25]);
    expect(run(corde, 11.5)).toEqual([10]);
  });
  it('enchaîne effort et repos, sans repos après la dernière série', () => {
    const at = (m: number) => phaseAt(corde, 0, m * MIN);
    expect(at(0)).toEqual({ kind: 'work', index: 0, round: 1, rounds: 5, leftMs: 5 * MIN });
    expect(at(5)).toEqual({ kind: 'rest', index: 1, round: 1, rounds: 5, leftMs: MIN });
    expect(at(6)).toMatchObject({ kind: 'work', index: 2, round: 2, leftMs: 5 * MIN });
    expect(at(29)).toMatchObject({ kind: 'work', round: 5, leftMs: 0 });
  });
  it('reprend plus tard avec les séries qui restent', () => {
    expect(timerLimitMs(corde, 10)).toBe(17 * MIN); // 3 × 5 + 2 × 1
    expect(phaseAt(corde, 10, 0)).toMatchObject({ round: 1, rounds: 3 });
    expect(timerLimitMs(corde, 12)).toBe(15 * MIN); // 13 min d'effort : 5 + 5 + 3, deux repos
    expect(phaseAt(corde, 12, 12 * MIN)).toMatchObject({ kind: 'work', round: 3, leftMs: 3 * MIN });
  });
  it('se dit en clair, et ne concerne que les séances découpées', () => {
    expect(describeIntervals(corde)).toBe('5 fois 5 min d’effort, 1 min de repos');
    expect(roundsOf({ ...corde, unit: 's', target: 160, intervals: { work: 20, rest: 10 } }, { work: 20, rest: 10 })).toBe(8);
    expect(phaseAt(lire, 0, MIN)).toBeNull();
  });
});
