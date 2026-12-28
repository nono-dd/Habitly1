import type { Goal, GoalStatus } from '../db/types.ts';
import { setGoalStatus } from './useGoals.ts';
import { showNotice } from './useNotice.ts';

const DONE: Record<GoalStatus, string> = {
  active: 'Objectif rouvert',
  completed: 'Objectif terminé',
  abandoned: 'Objectif abandonné',
};

/** Terminer, abandonner ou rouvrir : aussitôt fait, et le message permet de revenir en arrière. */
export async function changeGoalStatus(goal: Goal, status: GoalStatus): Promise<void> {
  const before = goal.status;
  await setGoalStatus(goal.id, status);
  showNotice({
    // Il suit l'utilisateur sur les autres écrans : il dit de quel objectif il parle.
    message: `${DONE[status]} : ${goal.title}`,
    action: { label: 'Annuler', run: () => before === 'active' ? setGoalStatus(goal.id,before) : setGoalStatus(goal.id, before, { closedOn: goal.closedOn }) },
    seconds: 10,
  });
}
