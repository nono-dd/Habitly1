import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Milestone } from '../db/types.ts';

/** Jalons d'un objectif MILESTONES. Réordonnancement par échange de `order`
 *  avec le voisin adjacent (pas de drag-and-drop en v1). */

export function useMilestonesForGoal(goalId: string): Milestone[] | undefined {
  return useLiveQuery(
    () => db.milestones.where('goalId').equals(goalId).sortBy('order'),
    [goalId],
  );
}

/** Tous les jalons, toutes habitudes confondues — pour calculer la progression
 *  de chaque objectif dans une liste (cf. `useAllLogs` de `useHabitLogs.ts`). */
export function useAllMilestones(): Milestone[] | undefined {
  return useLiveQuery(() => db.milestones.toArray(), []);
}

export async function addMilestone(
  goalId: string,
  title: string,
  description?: string,
  targetDate?: string,
): Promise<string> {
  return db.transaction('rw',[db.goals,db.milestones],async()=>{
  if(!await db.goals.get(goalId))throw new Error('Objectif supprimé');
  const existing = await db.milestones.where('goalId').equals(goalId).toArray();
  const order = existing.length === 0 ? 0 : Math.max(...existing.map((m) => m.order)) + 1;
  const id = crypto.randomUUID();
  await db.milestones.add({
    id,
    goalId,
    title,
    done: false,
    order,
    ...(description !== undefined ? { description } : {}),
    ...(targetDate !== undefined ? { targetDate } : {}),
  });
  return id;
  });
}

export async function toggleMilestone(id: string): Promise<void> {
  // Lue et écrite d'un seul geste : deux touches rapides ne se perdent pas.
  await db.milestones.update(id, (m) => {
    m.done = !m.done;
  });
}

/** Échange `order` avec le voisin adjacent dans le sens demandé. No-op si déjà
 *  en bout de liste. */
export async function reorderMilestone(id: string, direction: 'up' | 'down'): Promise<void> {
  const milestone = await db.milestones.get(id);
  if (!milestone) return;
  const siblings = await db.milestones.where('goalId').equals(milestone.goalId).sortBy('order');
  const index = siblings.findIndex((m) => m.id === id);
  const neighborIndex = direction === 'up' ? index - 1 : index + 1;
  const neighbor = siblings[neighborIndex];
  if (!neighbor) return;

  await db.transaction('rw', db.milestones, async () => {
    await db.milestones.update(milestone.id, { order: neighbor.order });
    await db.milestones.update(neighbor.id, { order: milestone.order });
  });
}

/** Rend l'étape retirée, pour pouvoir la remettre (cf. `restoreMilestone`). */
export async function deleteMilestone(id: string): Promise<Milestone | undefined> {
  return db.transaction('rw', db.milestones, async () => {
    const row = await db.milestones.get(id);
    await db.milestones.delete(id);
    return row;
  });
}

/** Remet une étape à sa place. Une autre a pu prendre son rang entre-temps : elle et
 *  les suivantes se décalent, sinon Monter / Descendre échangerait deux rangs égaux. */
export async function restoreMilestone(row: Milestone): Promise<void> {
  await db.transaction('rw', [db.goals,db.milestones], async () => {
    if(!await db.goals.get(row.goalId))throw new Error('Objectif supprimé');
    const siblings = await db.milestones.where('goalId').equals(row.goalId).toArray();
    if (siblings.some((m) => m.order === row.order)) {
      for (const m of siblings)
        if (m.order >= row.order) await db.milestones.update(m.id, { order: m.order + 1 });
    }
    await db.milestones.add(row);
  });
}
