import { describe, expect, it } from 'vitest';
import { byMoment, momentOf, type Moment } from './moments.ts';

describe('moments de la journée', () => {
  it.each<Moment>(['morning','afternoon','evening','any'])('moment %s indépendant du rappel', moment => {
    expect(momentOf({ moment, reminderTime: '05:00' })).toBe(moment);
    expect(momentOf({ moment })).toBe(moment);
  });
  it('ne déduit pas un moment historique à partir du rappel', () => {
    expect(momentOf({ reminderTime: '20:00' })).toBe('any');
  });

  it('garde l’ordre choisi dans chaque moment, sans moment vide', () => {
    const list: { id: string; moment?: Moment }[] = [{ id: 'a' }, { id: 'b', moment: 'evening' }, { id: 'c', moment: 'morning' }, { id: 'd', moment: 'morning' }];
    expect(byMoment(list).map((g) => [g.moment, g.habits.map((h) => h.id).join('')])).toEqual([
      ['morning', 'cd'], ['evening', 'b'], ['any', 'a'],
    ]);
  });
});
