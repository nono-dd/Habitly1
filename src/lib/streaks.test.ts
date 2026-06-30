import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import {
  getCurrentStreak,
  getBestStreak,
  missedExpectedDaysBeforeLastLog,
} from './streaks.ts';

/** Fige « aujourd'hui » au 2026-06-29 (un lundi) pour des assertions stables. */
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 5, 29, 12, 0, 0));
});
afterEach(() => vi.useRealTimers());

const daily: Habit = {
  id: 'h', name: 'Test', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, createdAt: '2026-01-01T00:00:00.000Z', archived: false,
};
// lun/mer/ven → getDay 1,3,5
const mwf: Habit = { ...daily, frequency: { type: 'SPECIFIC_DAYS', days: [1, 3, 5] } };

const log = (date: string): HabitLog => ({
  id: date,
  habitId: 'h',
  date,
  createdAt: `${date}T08:00:00.000Z`,
});

describe('getCurrentStreak (DAILY)', () => {
  it('vaut 0 sans aucun log', () => {
    expect(getCurrentStreak(daily, [])).toBe(0);
  });

  it('compte la série jusqu’à aujourd’hui', () => {
    const logs = ['2026-06-27', '2026-06-28', '2026-06-29'].map(log);
    expect(getCurrentStreak(daily, logs)).toBe(3);
  });

  it('aujourd’hui non coché ne casse pas la série (grâce)', () => {
    // logs jusqu’à hier, rien aujourd’hui
    const logs = ['2026-06-27', '2026-06-28'].map(log);
    expect(getCurrentStreak(daily, logs)).toBe(2);
  });

  it('un jour passé manqué casse la série', () => {
    // manque le 28, présent 27 et 29
    const logs = ['2026-06-27', '2026-06-29'].map(log);
    expect(getCurrentStreak(daily, logs)).toBe(1); // seul aujourd’hui compte
  });
});

describe('getCurrentStreak (SPECIFIC_DAYS lun/mer/ven)', () => {
  it('ignore les jours non attendus', () => {
    // attendus récents : ven 26, lun 29. Présents tous deux → série 2.
    const logs = ['2026-06-26', '2026-06-29'].map(log);
    expect(getCurrentStreak(mwf, logs)).toBe(2);
  });

  it('manquer un jour non attendu n’a aucun effet', () => {
    // present ven 26 et lun 29, samedi/dimanche non attendus → toujours 2
    const logs = ['2026-06-26', '2026-06-29'].map(log);
    expect(getCurrentStreak(mwf, logs)).toBe(2);
  });
});

describe('getBestStreak', () => {
  it('trouve la plus longue série passée même si la série actuelle est courte', () => {
    const logs = [
      '2026-06-10', '2026-06-11', '2026-06-12', '2026-06-13', // série de 4
      '2026-06-29', // série actuelle de 1
    ].map(log);
    expect(getBestStreak(daily, logs)).toBe(4);
    expect(getCurrentStreak(daily, logs)).toBe(1);
  });
});

describe('missedExpectedDaysBeforeLastLog', () => {
  it('compte les jours attendus manqués (DAILY)', () => {
    // avant-dernier 25, dernier 29 → 26,27,28 manqués = 3
    const logs = ['2026-06-25', '2026-06-29'].map(log);
    expect(missedExpectedDaysBeforeLastLog(daily, logs)).toBe(3);
  });

  it('ne compte que les jours attendus (lun/mer/ven)', () => {
    // avant-dernier mer 17, dernier lun 29 ; attendus entre : ven19,lun22,mer24,ven26 = 4
    const logs = ['2026-06-17', '2026-06-29'].map(log);
    expect(missedExpectedDaysBeforeLastLog(mwf, logs)).toBe(4);
  });

  it('renvoie 0 avec moins de deux logs', () => {
    expect(missedExpectedDaysBeforeLastLog(daily, [log('2026-06-29')])).toBe(0);
  });
});
