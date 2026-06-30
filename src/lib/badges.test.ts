import { describe, it, expect } from 'vitest';
import {
  evaluateBadges,
  HABIT_BADGES,
  GLOBAL_BADGES,
  type BadgeContext,
} from './badges.ts';

const ctx = (over: Partial<BadgeContext>): BadgeContext => ({
  currentStreak: 0,
  totalCompletions: 0,
  missedExpectedDays: 0,
  activeHabitsCount: 0,
  ...over,
});

describe('evaluateBadges (habitude)', () => {
  it('débloque plusieurs paliers d’un coup (toutes les règles)', () => {
    const newly = evaluateBadges(HABIT_BADGES, ctx({ currentStreak: 8, totalCompletions: 8 }), new Set());
    expect(newly).toContain('streak_3');
    expect(newly).toContain('streak_7');
    expect(newly).not.toContain('streak_14');
    expect(newly).toContain('total_1');
  });

  it('est idempotent : ignore les badges déjà acquis', () => {
    const earned = new Set(['streak_3']);
    const newly = evaluateBadges(HABIT_BADGES, ctx({ currentStreak: 7 }), earned);
    expect(newly).not.toContain('streak_3');
    expect(newly).toContain('streak_7');
  });

  it('débloque comeback au seuil de jours manqués', () => {
    expect(evaluateBadges(HABIT_BADGES, ctx({ missedExpectedDays: 3 }), new Set())).toContain('comeback');
    expect(evaluateBadges(HABIT_BADGES, ctx({ missedExpectedDays: 2 }), new Set())).not.toContain('comeback');
  });
});

describe('evaluateBadges (global)', () => {
  it('débloque multi_habit à 3 habitudes actives', () => {
    expect(evaluateBadges(GLOBAL_BADGES, ctx({ activeHabitsCount: 3 }), new Set())).toEqual(['multi_habit']);
    expect(evaluateBadges(GLOBAL_BADGES, ctx({ activeHabitsCount: 2 }), new Set())).toEqual([]);
  });
});
