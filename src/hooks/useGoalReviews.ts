import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { GoalReview } from '../db/types.ts';

/** Révisions périodiques manuelles — jamais de planification automatique,
 *  l'utilisateur déclenche lui-même chaque révision ("Faire le point"). */

/** Plus récentes en premier. */
export function useReviewsForGoal(goalId: string): GoalReview[] | undefined {
  return useLiveQuery(
    async () => (await db.goalReviews.where('goalId').equals(goalId).sortBy('date')).reverse(),
    [goalId],
  );
}

/** Si `newTargetDate` est fourni, met aussi à jour `Goal.targetDate` — une
 *  révision qui ajuste la date cible est le seul moyen prévu en v1 de la changer. */
export async function addReview(goalId: string, note: string, newTargetDate?: string): Promise<string> {
  const id = crypto.randomUUID();
  await db.transaction('rw',[db.goals,db.goalReviews],async()=>{
  if(!await db.goals.get(goalId))throw new Error('Objectif supprimé');
  await db.goalReviews.add({
    id,
    goalId,
    date: new Date().toISOString(),
    note,
    ...(newTargetDate !== undefined ? { newTargetDate } : {}),
  });
  if (newTargetDate !== undefined) {
    await db.goals.update(goalId, { targetDate: newTargetDate });
  }
  });
  return id;
}
