import { describe, expect, it } from 'vitest';
import { subDays } from 'date-fns';
import type { HabitLog } from '../db/types.ts';
import type { DayState } from './dayState.ts';
import { dayKey } from './frequency.ts';
import { describeForgotten, forgotYesterday } from './yesterday.ts';

const today = new Date(2026, 7, 12);
const ago = (n: number) => dayKey(subDays(today, n));
/** États par ancienneté ; tout le reste est manqué. */
const states = (known: Record<number, DayState>) => (date: Date) =>
  Object.entries(known).find(([n]) => ago(Number(n)) === dayKey(date))?.[1] ?? 'missed';
const none = new Map<string, HabitLog>();

describe('forgotYesterday', () => {
  it('hier vide, pour une habitude tenue récemment', () => {
    expect(forgotYesterday(states({ 2: 'done' }), none, today)).toBe(true);
    expect(forgotYesterday(states({ 1: 'frozen', 2: 'done' }), none, today)).toBe(true);
    expect(forgotYesterday(states({ 15: 'done' }), none, today)).toBe(true);
  });

  it('se tait pour une habitude délaissée', () => {
    expect(forgotYesterday(states({ 16: 'done' }), none, today)).toBe(false);
  });

  it.each(['done', 'skipped', 'off'] as DayState[])('se tait si hier est « %s »', (state) => {
    expect(forgotYesterday(states({ 1: state, 2: 'done' }), none, today)).toBe(false);
  });

  it('se tait si une note ou une quantité entamée y est déjà', () => {
    const log: HabitLog = { id: 'l', habitId: 'h', date: ago(1), createdAt: '', value: 0, target: 1, note: 'Malade' };
    expect(forgotYesterday(states({ 2: 'done' }), new Map([[log.date, log]]), today)).toBe(false);
  });
});

it('nomme une ou deux habitudes, compte au-delà', () => {
  expect(describeForgotten(['Lire'])).toBe('Hier n’est pas rempli pour Lire.');
  expect(describeForgotten(['Lire', 'Courir'])).toBe('Hier n’est pas rempli pour Lire et Courir.');
  expect(describeForgotten(['a', 'b', 'c'])).toBe('Hier n’est pas rempli pour 3 habitudes.');
});
