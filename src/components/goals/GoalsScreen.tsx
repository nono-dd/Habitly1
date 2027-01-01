import { useMemo, useState } from 'react';
import type { Goal, Milestone, Measurement } from '../../db/types.ts';
import { useActiveGoals, useCompletedOrAbandonedGoals } from '../../hooks/useGoals.ts';
import { useAllMilestones } from '../../hooks/useMilestones.ts';
import { useAllMeasurements } from '../../hooks/useMeasurements.ts';
import { useAllChallenges } from '../../hooks/useChallenges.ts';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { useAllLogs, groupLogsByHabit } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { dayKey } from '../../lib/frequency.ts';
import { goalSummary, linkedHabitId } from '../../lib/goals.ts';
import { Icon } from '../ui/Icon.tsx';
import { EmptyState, PageHeader, createButton, pageWidth, secondaryButton } from '../ui/kit.tsx';
import { Waiting } from '../ui/Waiting.tsx';
import { ChallengeForm, ChallengeSection } from './ChallengeSection.tsx';
import { GoalCard } from './GoalCard.tsx';

interface GoalsScreenProps {
  onOpenGoal: (goal: Goal) => void;
  onCreate: () => void;
}

/** Écran Objectifs : à clôturer, en cours, programmés, puis clôturés à la demande. */
export function GoalsScreen({ onOpenGoal, onCreate }: GoalsScreenProps) {
  const goals = useActiveGoals();
  const milestones = useAllMilestones();
  const measurements = useAllMeasurements();
  const habits = useAllHabits();
  const challenges = useAllChallenges();
  const closedGoals = useCompletedOrAbandonedGoals();
  const logs = useAllLogs();
  const today = useToday();
  const [closedOpen, setClosedOpen] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);

  const milestonesByGoal = useMemo(() => {
    const m = new Map<string, Milestone[]>();
    for (const ms of milestones ?? []) {
      const arr = m.get(ms.goalId);
      if (arr) arr.push(ms);
      else m.set(ms.goalId, [ms]);
    }
    return m;
  }, [milestones]);

  const measurementsByGoal = useMemo(() => {
    const m = new Map<string, Measurement[]>();
    for (const meas of measurements ?? []) {
      const arr = m.get(meas.goalId);
      if (arr) arr.push(meas);
      else m.set(meas.goalId, [meas]);
    }
    return m;
  }, [measurements]);

  const habitsById = useMemo(() => new Map((habits ?? []).map((h) => [h.id, h])), [habits]);
  const logsByHabit = useMemo(() => groupLogsByHabit(logs), [logs]);

  // Tout ou rien : ce qui arriverait d'abord descendrait quand le reste se glisse au-dessus.
  const loading =
    !goals || !milestones || !measurements || !habits || !logs || !challenges || !closedGoals;

  const contextOf = (goal: Goal) => {
    const habitId = linkedHabitId(goal);
    return {
      milestones: milestonesByGoal.get(goal.id) ?? [],
      measurements: measurementsByGoal.get(goal.id) ?? [],
      // Archivée, une habitude n'a plus de régularité à juger ; ses quantités, elles, restent.
      habit: habitId ? habitsById.get(habitId) : undefined,
      habitLogs: (habitId && logsByHabit.get(habitId)) || [],
      today,
    };
  };
  const day = dayKey(today);
  const groups = { ready: [] as Goal[], ongoing: [] as Goal[], later: [] as Goal[] };
  if (!loading)
    for (const goal of goals)
      groups[goal.startDate > day ? 'later' : goalSummary(goal, contextOf(goal)).reached ? 'ready' : 'ongoing'].push(goal);
  const cards = (list: Goal[], size?: 'petit') => (
    <div className="grid gap-2 md:grid-cols-2 md:gap-3">
      {list.map((goal) => (
        <GoalCard
          key={goal.id}
          goal={goal}
          context={contextOf(goal)}
          {...(size ? { size } : { footer: true })}
          onOpen={() => onOpenGoal(goal)}
        />
      ))}
    </div>
  );

  return (
    <div>
      <PageHeader title="Objectifs" />

      {loading ? <Waiting /> : (
      /* Ordinateur : objectifs à gauche, défis du mois à droite. */
      <div
        className={`${pageWidth} flex flex-col gap-6 py-5 md:pt-6 xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start xl:gap-x-8 2xl:grid-cols-[minmax(0,1fr)_420px]`}
      >
        {/* En tête de liste : leur place ne dépend pas du nombre d'objectifs. */}
        <div className="flex flex-wrap gap-2 whitespace-nowrap sm:gap-3 xl:col-span-2">
          <button onClick={onCreate} className={`${createButton} !px-3 max-sm:flex-auto sm:!px-5`}>
            <Icon name="plus" size={20} stroke={2.4} />
            Créer un objectif
          </button>
          <button onClick={() => setChallengeOpen(true)} className={`${secondaryButton} !px-3 max-sm:flex-auto sm:!px-5`}>
            <Icon name="plus" size={20} stroke={2.4} />
            Créer un défi
          </button>
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          {goals.length === 0 && (
            <EmptyState>Aucun objectif en cours</EmptyState>
          )}
          {groups.ready.length > 0 && (
            <section>
              <h2 className={sectionTitle}>Prêts à clôturer</h2>
              <p className="-mt-2 mb-3 text-sm text-muted">Ouvre un objectif pour le clôturer.</p>
              {cards(groups.ready)}
            </section>
          )}
          {groups.ongoing.length > 0 && (
            <section>
              <h2 className={sectionTitle}>En cours</h2>
              {cards(groups.ongoing, 'petit')}
            </section>
          )}
          {groups.later.length > 0 && (
            <section>
              <h2 className={sectionTitle}>Programmés</h2>
              {cards(groups.later, 'petit')}
            </section>
          )}
          {closedGoals.length > 0 && (
            <section>
              <button
                onClick={() => setClosedOpen(!closedOpen)}
                aria-expanded={closedOpen}
                className="mb-2 flex min-h-12 w-full items-center justify-between gap-3 text-left text-base font-semibold text-ink"
              >
                <span>
                  Clôturés <span className="font-normal text-muted">{closedGoals.length}</span>
                </span>
                <Icon name={closedOpen ? 'chevronUp' : 'chevronDown'} size={20} />
              </button>
              {closedOpen && cards(closedGoals, 'petit')}
            </section>
          )}
        </div>

        {/* Les logs lui sont passés, pas relus : deux `useAllLogs` sur le même
            écran, c'est deux relectures de toute la table à chaque check-in. */}
        <ChallengeSection challenges={challenges} habits={habits} logsByHabit={logsByHabit} />
      </div>
      )}
      {challengeOpen && <ChallengeForm challenges={challenges ?? []} logsByHabit={logsByHabit} onClose={() => setChallengeOpen(false)} />}
    </div>
  );
}

const sectionTitle = 'titre mb-3 text-xl leading-tight text-ink';
