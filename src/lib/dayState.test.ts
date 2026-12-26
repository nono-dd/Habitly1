import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import { dayStates } from './dayState.ts';
import { scanStreaks } from './streaks.ts';
import { logsByDate } from './tracking.ts';

const daily: Habit = {
  id: 'h', name: 'Test', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' }, activeTimerStartedAt: null,
  createdAt: '2026-06-01T08:00:00.000Z', archived: false,
};
const log = (day: number): HabitLog => {
  const date = `2026-06-${String(day).padStart(2, '0')}`;
  return { id: date, habitId: 'h', date, createdAt: `${date}T08:00:00.000Z` };
};
const today = new Date(2026, 5, 17); // mercredi

function states(habit: Habit, done: number[], days: number[]) {
  const logs = done.map(log);
  const stateOf = dayStates(habit, logsByDate(logs), today, scanStreaks(habit, logs, today).frozenDays);
  return days.map((d) => stateOf(new Date(2026, 5, d)));
}

describe('dayStates', () => {
  it('distingue fait, gelé, manqué, à faire et à venir', () => {
    // Sept jours faits gagnent un gel : il sauve le 8, plus rien ne sauve le 9.
    expect(states(daily, [1, 2, 3, 4, 5, 6, 7], [7, 8, 9, 17, 18])).toEqual([
      'done', 'frozen', 'missed', 'todo', 'future',
    ]);
  });

  it('ne reproche ni un jour non prévu, ni un jour d’avant la création', () => {
    const mwf: Habit = { ...daily, frequency: { type: 'SPECIFIC_DAYS', days: [1, 3, 5] } };
    expect(states(mwf, [16], [15, 16, 14])).toEqual(['missed', 'done', 'rest']);
    expect(states({ ...daily, createdAt: '2026-06-10T08:00:00.000Z' }, [], [9, 11])).toEqual(['rest', 'missed']);
  });

  it('en pause : passé si c’était prévu, fait si c’est fait quand même', () => {
    const mwf: Habit = {
      ...daily,
      frequency: { type: 'SPECIFIC_DAYS', days: [1, 3, 5] },
      pauses: [{ from: '2026-06-09' }],
    };
    expect(states(mwf, [12], [8, 10, 11, 12, 17])).toEqual(['missed', 'paused', 'rest', 'done', 'paused']);
  });

  it('un jour passé reste passé, même si un gel l’avait sauvé', () => {
    const skipped: Habit = { ...daily, pauses: [{ from: '2026-06-08', until: '2026-06-09' }] };
    expect(states(skipped, [1, 2, 3, 4, 5, 6, 7], [8, 9])).toEqual(['paused', 'frozen']);
  });
});
