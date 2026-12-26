import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Goal, GoalStatus, Milestone } from '../db/types.ts';
import { linkedHabitId, sortGoalsByPriority } from '../lib/goals.ts';

/**
 * Accès aux objectifs. Toute la persistance passe par ici : les composants
 * n'appellent jamais `db` directement (cf. CLAUDE.md). Miroir de `useHabits.ts`.
 */

export type GoalDraft = Omit<Goal, 'id' | 'createdAt' | 'status'>;

/** Objectifs actifs, triés par priorité (haute → basse) puis date de création. */
export function useActiveGoals(): Goal[] | undefined {
  return useLiveQuery(
    async () =>
      sortGoalsByPriority(await db.goals.orderBy('createdAt').filter((g) => g.status === 'active').toArray()),
    [],
  );
}

/**
 * Un objectif par id, réactif. Contrairement à `Habit` (où `App.tsx` porte un
 * état local mis à jour de façon optimiste après `updateHabit`, jamais muté
 * ailleurs), un `Goal` peut être modifié depuis un composant enfant de l'écran
 * détail (ex. `GoalReviewSheet` change `targetDate` via `addReview`) sans passer
 * par le formulaire d'édition — un état local figé dans `App.tsx` deviendrait
 * périmé. `GoalDetailScreen` doit donc lire l'objectif courant via ce hook.
 */
export function useGoal(id: string): Goal | undefined {
  return useLiveQuery(() => db.goals.get(id), [id]);
}

/** Objectifs actifs que cette habitude fait avancer. */
export function useGoalsOfHabit(habitId: string): Goal[] | undefined {
  return useLiveQuery(
    async () =>
      sortGoalsByPriority(
        await db.goals.where('status').equals('active').filter((g) => linkedHabitId(g) === habitId).toArray(),
      ),
    [habitId],
  );
}

/** Objectifs terminés ou abandonnés. */
export function useCompletedOrAbandonedGoals(): Goal[] | undefined {
  return useLiveQuery(
    () => db.goals.orderBy('createdAt').filter((g) => g.status !== 'active').toArray(),
    [],
  );
}

/** @param steps intitulés des premières étapes (objectif MILESTONES), dans l'ordre. */
export async function createGoal(draft: GoalDraft, steps: readonly string[] = []): Promise<string> {
  const goal: Goal = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: 'active',
    ...draft,
  };
  const milestones: Milestone[] = steps.map((title, order) => ({
    id: crypto.randomUUID(),
    goalId: goal.id,
    title,
    done: false,
    order,
  }));
  // Ensemble ou pas du tout : un objectif sans les étapes saisies serait trompeur.
  await db.transaction('rw', db.goals, db.milestones, async () => {
    await db.goals.add(goal);
    await db.milestones.bulkAdd(milestones);
  });
  return goal.id;
}

export async function updateGoal(id: string, changes: Partial<GoalDraft>): Promise<void> {
  await db.goals.update(id, changes);
}

export async function setGoalStatus(id: string, status: GoalStatus): Promise<void> {
  await db.goals.update(id, { status });
}
