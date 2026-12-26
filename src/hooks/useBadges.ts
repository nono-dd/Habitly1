import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { EarnedBadge } from '../db/types.ts';
import {
  getCurrentStreak,
  missedExpectedDaysBeforeLastLog,
  countCompleteDays,
} from '../lib/streaks.ts';
import {
  describeNewBadges,
  evaluateBadges,
  HABIT_BADGES,
  GLOBAL_BADGES,
  type BadgeContext,
} from '../lib/badges.ts';
import { announce } from './useNotice.ts';

/**
 * Persistance & évaluation des badges. Seule couche qui écrit dans `earnedBadges`.
 * L'évaluation lit la base, calcule le contexte via les fonctions pures de
 * lib/streaks + lib/badges, puis insère les nouveaux EarnedBadge (append-only).
 */

/** Tous les badges acquis (réactif). */
export function useEarnedBadges(): EarnedBadge[] | undefined {
  return useLiveQuery(() => db.earnedBadges.toArray(), []);
}

/**
 * Évalue les badges « habitude » après un check-in. À appeler juste après
 * l'insertion d'un HabitLog. Un badge gagné s'annonce, une fois. Renvoie les ids nouvellement débloqués.
 */
export async function awardForHabit(habitId: string): Promise<string[]> {
  const habit = await db.habits.get(habitId);
  if (!habit) return [];
  const logs = await db.habitLogs.where('habitId').equals(habitId).toArray();

  const ctx: BadgeContext = {
    currentStreak: getCurrentStreak(habit, logs),
    totalCompletions: countCompleteDays(habit, logs),
    missedExpectedDays: missedExpectedDaysBeforeLastLog(habit, logs),
    activeHabitsCount: 0, // non pertinent pour les badges d'habitude
  };

  const earned = await db.earnedBadges.where('habitId').equals(habitId).toArray();
  const earnedSet = new Set(earned.map((b) => b.badgeType));
  const newly = evaluateBadges(HABIT_BADGES, ctx, earnedSet);

  if (newly.length) {
    await db.earnedBadges.bulkAdd(
      newly.map((badgeType) => ({
        id: crypto.randomUUID(),
        habitId,
        badgeType,
        earnedAt: new Date().toISOString(),
      })),
    );
    announce(describeNewBadges(newly, habit.name));
  }
  return newly;
}

/**
 * Évalue les badges « globaux » (multi_habit). À appeler après toute
 * création / modification / archivage d'habitude.
 */
export async function awardGlobal(): Promise<string[]> {
  const activeHabitsCount = await db.habits.filter((h) => !h.archived).count();
  const ctx: BadgeContext = {
    currentStreak: 0,
    totalCompletions: 0,
    missedExpectedDays: 0,
    activeHabitsCount,
  };

  const earned = await db.earnedBadges.filter((b) => b.habitId === undefined).toArray();
  const earnedSet = new Set(earned.map((b) => b.badgeType));
  const newly = evaluateBadges(GLOBAL_BADGES, ctx, earnedSet);

  if (newly.length) {
    await db.earnedBadges.bulkAdd(
      newly.map((badgeType) => ({
        id: crypto.randomUUID(),
        badgeType,
        earnedAt: new Date().toISOString(),
      })),
    );
    announce(describeNewBadges(newly));
  }
  return newly;
}
