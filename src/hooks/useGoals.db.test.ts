/** Création d'un objectif avec ses premières étapes, contre une vraie base Dexie. */
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db/db.ts';
import { createGoal, type GoalDraft } from './useGoals.ts';
import { addMilestone } from './useMilestones.ts';

const brouillon: GoalDraft = {
  title: 'Semi-marathon',
  description: '',
  category: '',
  startDate: '2026-08-12',
  targetDate: '2027-05-31',
  priority: 'medium',
  tracking: { type: 'MILESTONES' },
};

beforeEach(() => Promise.all([db.goals.clear(), db.milestones.clear()]));

describe('createGoal', () => {
  it('enregistre les étapes dans l’ordre, et les suivantes s’ajoutent après', async () => {
    const id = await createGoal(brouillon, ['10 km', '15 km']);
    await addMilestone(id, '21 km');
    expect(await db.goals.get(id)).toMatchObject({ ...brouillon, status: 'active' });
    const etapes = await db.milestones.where('goalId').equals(id).sortBy('order');
    expect(etapes.map((m) => [m.title, m.order, m.done])).toEqual([
      ['10 km', 0, false],
      ['15 km', 1, false],
      ['21 km', 2, false],
    ]);
  });

  it('sans étape, n’en invente aucune', async () => {
    await createGoal(brouillon);
    expect(await db.milestones.count()).toBe(0);
  });
});
