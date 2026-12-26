import { describe, expect, it } from 'vitest';
import { byMoment, momentOf } from './moments.ts';

describe('moments de la journée', () => {
  it.each([
    [undefined, 'any'], ['05:00', 'morning'], ['11:59', 'morning'], ['12:00', 'afternoon'],
    ['17:59', 'afternoon'], ['18:00', 'evening'], ['00:30', 'evening'],
  ])('%s : %s', (reminderTime, moment) => {
    expect(momentOf({ reminderTime })).toBe(moment);
  });

  it('garde l’ordre choisi dans chaque moment, sans moment vide', () => {
    const list = [{ id: 'a' }, { id: 'b', reminderTime: '20:00' }, { id: 'c', reminderTime: '07:00' }, { id: 'd', reminderTime: '06:00' }];
    expect(byMoment(list).map((g) => [g.moment, g.habits.map((h) => h.id).join('')])).toEqual([
      ['morning', 'cd'], ['evening', 'b'], ['any', 'a'],
    ]);
  });
});
