import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog, TrackingType } from '../db/types.ts';
import { correctQuantity, isDayComplete } from './tracking.ts';

const quantity: TrackingType = { type: 'QUANTITY', unit: 'pages', target: 10, inputMode: 'manual' };
const routine: TrackingType = { type: 'CHECKLIST', items: [{ id: 'a', label: 'A' }] };
const boolean: TrackingType = { type: 'BOOLEAN' };
const habit = (tracking: TrackingType): Habit => ({
  id: 'h', name: 'Lire', icon: 'book', color: '#0A1240', frequency: { type: 'DAILY' },
  createdAt: '2026-01-01T12:00:00Z', archived: false, activeTimerStartedAt: null, tracking,
});
const entry = (fields: Partial<HabitLog>): HabitLog => ({
  id: 'l', habitId: 'h', date: '2026-08-11', createdAt: '2026-08-11T12:00:00Z', ...fields,
});

describe('historical verdict (AT-04/05/06/07)', () => {
  it.each([boolean, quantity, routine])('preserves a frozen partial result across modes: $type', (tracking) => {
    expect(isDayComplete(habit(tracking), entry({ value: 5, target: 20 }))).toBe(false);
    expect(isDayComplete(habit(tracking), entry({ value: 20, target: 20 }))).toBe(true);
    expect(isDayComplete(habit(tracking), entry({ value: 2, target: 3, checkedItems: ['a', 'b'] }))).toBe(false);
  });

  it.each([boolean, quantity, routine])('preserves a formerly checked boolean: $type', (tracking) => {
    expect(isDayComplete(habit(tracking), entry({ target: 0 }))).toBe(true);
    expect(isDayComplete(habit(tracking), entry({ value: 0, target: 0, note: 'Repos' }))).toBe(false);
    expect(isDayComplete(habit(tracking), entry({ value: 0, target: 20, note: 'Repos' }))).toBe(false);
    expect(isDayComplete(habit(tracking), entry({ target: 20 }))).toBe(false);
  });

  it('keeps a positive historical target when correcting the total to zero with a note', () => {
    const correction = correctQuantity(entry({ value: 5, target: 20, note: 'Note' }), 0, quantity);
    expect(correction).toEqual({ value: 0, target: 20, note: 'Note' });
    expect(isDayComplete(habit(quantity), entry(correction!))).toBe(false);
  });
});
