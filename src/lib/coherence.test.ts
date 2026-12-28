import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import { regularity } from './regularity.ts';
import { buildWeeklyRecap } from './weeklyRecap.ts';
import { periodCount, scanStreaks, recentRecord } from './streaks.ts';
import { dueReminders } from './reminders.ts';
import { dayStates } from './dayState.ts';
import { logsByDate } from './tracking.ts';

const day = (key: string) => new Date(`${key}T12:00:00`);
const habit: Habit = {
  id: 'h', name: 'Lire', icon: 'book', color: '#1b3df2', createdAt: '2026-06-01T08:00:00',
  archived: false, activeTimerStartedAt: null, frequency: { type: 'TIMES_PER_WEEK', times: 3 },
  tracking: { type: 'BOOLEAN' }, reminderTime: '09:00',
  pauses: [{ from: '2026-06-11', until: '2026-06-13' }],
};
const log = (date: string, value?: number, target?: number): HabitLog => ({
  id: date, habitId: 'h', date, createdAt: date, ...(value === undefined ? {} : { value }),
  ...(target === undefined ? {} : { target }),
});

describe('coherence entre les consommateurs de quota', () => {
  it('meme quota ajuste dans le detail, le rappel et les bilans, sans anticipation', () => {
    const logs = [log('2026-06-08'), log('2026-06-09'), log('2026-06-12'), log('2026-06-14'), log('2026-06-15')];
    const entries = logsByDate(logs);
    expect(periodCount(habit, entries, day('2026-06-10'))).toEqual({ period: 'week', done: 2, times: 2 });
    expect(dueReminders([habit], new Map([['h', logs]]), day('2026-06-10'), new Set())).toEqual([]);
    const result = regularity(habit, entries, day('2026-06-15'), 7);
    // A third eligible realization preserves the original quota; the paused realization is extra.
    expect(result).toMatchObject({ done: 3, expected: 3, pct: 100 });
    expect(buildWeeklyRecap([habit], logs, [], day('2026-06-15'))).toMatchObject({ done: 3, expected: 3, pct: 100 });
    expect(dayStates(habit, entries, day('2026-06-15'), [])(day('2026-06-10'))).toBe('rest');
  });

  it('un relevé récent compte les quotas clos sans attribuer leurs manques à des jours fixes', () => {
    const logs = [log('2026-06-01'), log('2026-06-02'), log('2026-06-03'), log('2026-06-08')];
    expect(recentRecord(habit, logs, day('2026-06-15'))).toEqual({ done: 4, expected: 5 });
  });

  it('une cible manquante reste inconnue, une cible datée incomplète est partielle', () => {
    const fixed: Habit = { ...habit, frequency: { type: 'DAILY' }, pauses: [], tracking: { type: 'QUANTITY', unit: 'pages', target: 10, inputMode: 'manual' } };
    const entries = logsByDate([log('2026-06-08', 20), log('2026-06-09', 5, 20), log('2026-06-10', 20, 20)]);
    const state = dayStates(fixed, entries, day('2026-06-11'), []);
    expect(state(day('2026-06-08'))).toBe('unknown');
    expect(state(day('2026-06-09'))).toBe('partial');
    expect(state(day('2026-06-10'))).toBe('done');
    expect(regularity(fixed, entries, day('2026-06-11'), 3)).toMatchObject({ unknown: 1, expected: 2, done: 1, pct: 50 });
    expect(scanStreaks(fixed, [...entries.values()], day('2026-06-11')).current).toBe(1);
  });
});
