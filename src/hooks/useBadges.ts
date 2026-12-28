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

/** Une récompense secondaire ne doit jamais faire croire qu'une saisie déjà
 * enregistrée a échoué, notamment un cumul que l'utilisateur pourrait répéter. */
function badgeFailure(error: unknown): undefined {
  console.error('Réévaluation des réussites impossible :', error);
  announce('Données enregistrées. Réussites non actualisées.');
  return undefined;
}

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
  const result = await db.transaction('rw', [db.habits, db.habitLogs, db.earnedBadges], async () => {
  const habit = await db.habits.get(habitId);
  if (!habit) return undefined;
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
  }
  return { newly, name: habit.name };
  }).catch(badgeFailure);
  if (result?.newly.length) announce(describeNewBadges(result.newly, result.name));
  return result?.newly ?? [];
}

/**
 * Évalue les badges « globaux » (multi_habit). À appeler après toute
 * création / modification / archivage d'habitude.
 */
export async function awardGlobal(): Promise<string[]> {
  const awarded = await db.transaction('rw', [db.habits, db.earnedBadges], async () => {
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
  }
  return newly;
  }).catch(badgeFailure);
  if (awarded?.length) announce(describeNewBadges(awarded));
  return awarded ?? [];
}
