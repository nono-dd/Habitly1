import { describe, it, expect } from 'vitest';
import type { HabitLog } from '../db/types.ts';
import { groupLogsByHabit, groupLogDates } from './useHabitLogs.ts';

const log = (habitId: string, date: string): HabitLog => ({
  id: `${habitId}-${date}`,
  habitId,
  date,
  createdAt: `${date}T08:00:00.000Z`,
});

describe('groupLogsByHabit', () => {
  it('range chaque log sous son habitude, dans l’ordre d’arrivée', () => {
    const a1 = log('h1', '2026-08-10');
    const a2 = log('h1', '2026-08-11');
    const b1 = log('h2', '2026-08-11');
    const carte = groupLogsByHabit([a1, b1, a2]);
    expect(carte.get('h1')).toEqual([a1, a2]);
    expect(carte.get('h2')).toEqual([b1]);
  });

  it('n’invente pas d’entrée pour une habitude sans log', () => {
    // Les appelants font `carte.get(id) ?? []` : une entrée vide serait un
    // mensonge sur ce que la base contient.
    const carte = groupLogsByHabit([log('h1', '2026-08-11')]);
    expect(carte.has('h2')).toBe(false);
    expect(carte.size).toBe(1);
  });

  it('accepte `undefined` — les hooks Dexie ne servent rien au premier rendu', () => {
    expect(groupLogsByHabit(undefined).size).toBe(0);
    expect(groupLogsByHabit([]).size).toBe(0);
  });
});

describe('groupLogDates', () => {
  it('indexe par habitude puis par jour', () => {
    const a = log('h1', '2026-08-10');
    const b = log('h1', '2026-08-11');
    const carte = groupLogDates([a, b, log('h2', '2026-08-11')]);
    expect(carte.get('h1')?.get('2026-08-10')).toBe(a);
    expect(carte.get('h1')?.get('2026-08-11')).toBe(b);
    expect(carte.get('h2')?.size).toBe(1);
  });

  it('un seul log par jour : le dernier vu l’emporte', () => {
    // L'unicité (habitId, date) est garantie par l'index composé ; si deux logs
    // du même jour arrivaient malgré tout, la carte ne doit pas en perdre la
    // trace silencieusement en gardant le premier.
    const ancien = log('h1', '2026-08-11');
    const recent = { ...ancien, id: 'autre', value: 3 };
    expect(groupLogDates([ancien, recent]).get('h1')?.get('2026-08-11')).toBe(recent);
  });
});
