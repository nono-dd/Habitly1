import { describe, expect, it } from 'vitest';
import { describeNewBadges } from './badges.ts';

describe('describeNewBadges', () => {
  it('un badge, avec son habitude', () => {
    expect(describeNewBadges(['streak_7'], 'Lecture')).toBe('Badge gagné avec Lecture : série de 7 jours.');
  });
  it('plusieurs d’un coup : le plus haut de chaque sorte, les autres comptés', () => {
    expect(describeNewBadges(['streak_7', 'streak_30', 'total_10'], 'Lecture')).toMatch(
      /^3 badges gagnés avec Lecture : série de 30 jours, 10 complétions et 1 autre\.$/,
    );
  });
  it('sans habitude', () => {
    expect(describeNewBadges(['multi_habit'])).toBe('Badge gagné : 3 habitudes actives.');
  });
});
