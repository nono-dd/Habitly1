import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import { isDayComplete, formatValue, formatProgress, computeElapsedValue, timerTargetMs } from './tracking.ts';

const base: Omit<Habit, 'tracking'> = {
  id: 'h', name: 'Test', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, createdAt: '2026-01-01T00:00:00.000Z', archived: false,
  activeTimerStartedAt: null,
};
const boolHabit: Habit = { ...base, tracking: { type: 'BOOLEAN' } };
const waterHabit: Habit = {
  ...base,
  tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' },
};

const log = (value?: number): HabitLog => ({
  id: 'l', habitId: 'h', date: '2026-06-29', createdAt: '2026-06-29T08:00:00.000Z',
  ...(value !== undefined ? { value } : {}),
});

describe('isDayComplete', () => {
  it('BOOLEAN : complet dès qu’un log existe', () => {
    expect(isDayComplete(boolHabit, log())).toBe(true);
    expect(isDayComplete(boolHabit, undefined)).toBe(false);
  });

  it('QUANTITY : incomplet sous l’objectif, complet à l’objectif ou au-delà', () => {
    expect(isDayComplete(waterHabit, log(1.5))).toBe(false);
    expect(isDayComplete(waterHabit, log(2))).toBe(true);
    expect(isDayComplete(waterHabit, log(3))).toBe(true);
  });

  it('QUANTITY : aucun log => incomplet', () => {
    expect(isDayComplete(waterHabit, undefined)).toBe(false);
  });

  it('QUANTITY : log sans value (défensif) => incomplet si target > 0', () => {
    expect(isDayComplete(waterHabit, log(undefined))).toBe(false);
  });

  it('habitude ancienne sans `tracking` => repli BOOLEAN', () => {
    const legacy = { ...boolHabit, tracking: undefined } as unknown as Habit;
    expect(isDayComplete(legacy, log())).toBe(true);
  });
});

describe('formatValue / formatProgress', () => {
  it('formate une valeur avec unité', () => {
    expect(formatValue(waterHabit, 1.5)).toBe('1.5 L');
  });

  it('arrondit à 2 décimales', () => {
    expect(formatValue(waterHabit, 1.23456)).toBe('1.23 L');
  });

  it('formatProgress affiche valeur / objectif', () => {
    expect(formatProgress(waterHabit, 1.5)).toBe('1.5 / 2 L');
  });

  it('formatProgress vide pour une habitude BOOLEAN', () => {
    expect(formatProgress(boolHabit, 1)).toBe('');
  });
});

describe('timerTargetMs', () => {
  it('minutes (comportement historique)', () => {
    expect(timerTargetMs({ type: 'QUANTITY', unit: 'min', target: 5, inputMode: 'timer' })).toBe(300_000);
  });

  it('secondes quand l’unité est « s »', () => {
    expect(timerTargetMs({ type: 'QUANTITY', unit: 's', target: 30, inputMode: 'timer' })).toBe(30_000);
  });
});

describe('computeElapsedValue', () => {
  const start = '2026-06-29T08:00:00.000Z';

  it('minutes arrondies au plus proche', () => {
    expect(computeElapsedValue('min', start, new Date('2026-06-29T08:12:30.000Z'))).toBe(13);
  });

  it('secondes quand l’unité est « s »', () => {
    expect(computeElapsedValue('s', start, new Date('2026-06-29T08:00:42.400Z'))).toBe(42);
  });

  it('ne renvoie jamais de valeur négative (horloge locale en retard)', () => {
    const now = new Date('2026-06-29T07:59:00.000Z');
    expect(computeElapsedValue('min', start, now)).toBe(0);
    expect(computeElapsedValue('s', start, now)).toBe(0);
  });
});
