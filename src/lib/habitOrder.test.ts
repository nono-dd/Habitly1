import { describe, it, expect } from 'vitest';
import type { Habit } from '../db/types.ts';
import { sortHabits, applySubsetOrder } from './habitOrder.ts';

const habit = (id: string, createdAt: string, order?: number): Habit => ({
  id, name: id, icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' }, activeTimerStartedAt: null,
  createdAt, archived: false,
  ...(order !== undefined ? { order } : {}),
});

describe('sortHabits', () => {
  it('sans rang : tri par date de création (comportement historique)', () => {
    const habits = [habit('b', '2026-02-01'), habit('a', '2026-01-01')];
    expect(sortHabits(habits).map((h) => h.id)).toEqual(['a', 'b']);
  });

  it('les rangs manuels priment, les sans-rang passent en dernier', () => {
    const habits = [
      habit('vieux', '2026-01-01'), // sans rang, pourtant le plus ancien
      habit('b', '2026-03-01', 1),
      habit('a', '2026-04-01', 0),
    ];
    expect(sortHabits(habits).map((h) => h.id)).toEqual(['a', 'b', 'vieux']);
  });

  it('ne mute pas le tableau d’entrée', () => {
    const habits = [habit('b', '2026-02-01'), habit('a', '2026-01-01')];
    sortHabits(habits);
    expect(habits.map((h) => h.id)).toEqual(['b', 'a']);
  });
});

describe('applySubsetOrder', () => {
  it('réordonne le sous-ensemble affiché sans déplacer les autres', () => {
    // liste complète a,b,c,d,e — affichés : b,d → inversés : d,b
    expect(applySubsetOrder(['a', 'b', 'c', 'd', 'e'], ['d', 'b'])).toEqual(['a', 'd', 'c', 'b', 'e']);
  });

  it('sous-ensemble = liste complète : ordre repris tel quel', () => {
    expect(applySubsetOrder(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'a', 'b']);
  });

  it('sous-ensemble inchangé : liste identique', () => {
    expect(applySubsetOrder(['a', 'b', 'c'], ['a', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('ignore un id du sous-ensemble absent de la liste complète (défensif)', () => {
    expect(applySubsetOrder(['a', 'b', 'c'], ['c', 'zzz', 'a'])).toEqual(['c', 'b', 'a']);
  });

  it('sous-ensemble vide : liste inchangée', () => {
    expect(applySubsetOrder(['a', 'b'], [])).toEqual(['a', 'b']);
  });
});
