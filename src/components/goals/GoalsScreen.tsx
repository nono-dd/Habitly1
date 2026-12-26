import { useMemo, useState } from 'react';
import type { Goal, GoalPriority, Habit, Milestone, Measurement } from '../../db/types.ts';
import { useActiveGoals, useCompletedOrAbandonedGoals } from '../../hooks/useGoals.ts';
import { useAllMilestones } from '../../hooks/useMilestones.ts';
import { useAllMeasurements } from '../../hooks/useMeasurements.ts';
import { useAllChallenges } from '../../hooks/useChallenges.ts';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { useAllLogs, groupLogsByHabit } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { goalFacts, goalProgress, daysRemaining, linkedHabitId } from '../../lib/goals.ts';
import { formatPct, plural } from '../../lib/tracking.ts';
import { Icon } from '../ui/Icon.tsx';
import { EmptyState, PageHeader, ProgressBar, clickableCard, pageWidth, primaryButton } from '../ui/kit.tsx';
import { Waiting } from '../ui/Waiting.tsx';
import { onActivateKey } from '../ui/a11y.ts';
import { ChallengeSection } from './ChallengeSection.tsx';

interface GoalsScreenProps {
  onOpenGoal: (goal: Goal) => void;
  onCreate: () => void;
}

const PRIORITY_LABEL: Record<GoalPriority, string> = { low: 'basse', medium: 'moyenne', high: 'haute' };

/** Écran Objectifs : liste des objectifs actifs (progression, jours restants,
 *  priorité) + section terminés/abandonnés repliable, façon ArchivedSection. */
export function GoalsScreen({ onOpenGoal, onCreate }: GoalsScreenProps) {
  const goals = useActiveGoals();
  const milestones = useAllMilestones();
  const measurements = useAllMeasurements();
  const habits = useAllHabits();
  const challenges = useAllChallenges();
  const closedGoals = useCompletedOrAbandonedGoals();
  const logs = useAllLogs();
  const today = useToday();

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

  return (
    <div>
      <PageHeader title="Objectifs">
        {/* Dès la tablette, la navigation latérale porte cette action. */}
        <button onClick={onCreate} className={`${primaryButton} !px-4 text-sm md:hidden`}>
          <Icon name="plus" size={18} stroke={2.4} />
          <span>Nouvel objectif</span>
        </button>
      </PageHeader>

      {loading ? <Waiting /> : (
      /* Ordinateur : objectifs à gauche, défis du mois à droite. */
      <div
        className={`${pageWidth} flex flex-col gap-3 pb-8 pt-5 md:pt-6 xl:grid xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start xl:gap-x-8 2xl:grid-cols-[minmax(0,1fr)_420px]`}
      >
        <div className="min-w-0">
        {goals.length === 0 ? (
          <EmptyState>Aucun objectif. Choisis « Nouvel objectif » pour commencer.</EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 md:gap-4 2xl:grid-cols-3">
            {goals.map((goal) => {
              const habitId = linkedHabitId(goal);
              const linked = habitId ? habitsById.get(habitId) : undefined;
              // Archivée, une habitude n'a plus de régularité à juger ; ses quantités, elles, restent.
              const habit = goal.tracking.type === 'QUALITATIVE' && linked?.archived ? undefined : linked;
              const habitLogs = (habitId && logsByHabit.get(habitId)) || [];
              const context = {
                milestones: milestonesByGoal.get(goal.id) ?? [],
                measurements: measurementsByGoal.get(goal.id) ?? [],
                habit,
                habitLogs,
                today,
              };
              return (
                <GoalCard
                  key={goal.id}
                  goal={goal}
                  habit={habit}
                  pct={goalProgress(goal, context)}
                  facts={goalFacts(goal, context)}
                  today={today}
                  onOpen={() => onOpenGoal(goal)}
                />
              );
            })}
          </div>
        )}
        </div>

        {/* Les logs lui sont passés, pas relus : deux `useAllLogs` sur le même
            écran, c'est deux relectures de toute la table à chaque check-in. */}
        <ChallengeSection challenges={challenges} habits={habits} logsByHabit={logsByHabit} />

        <CompletedOrAbandonedSection goals={closedGoals} onOpenGoal={onOpenGoal} />
      </div>
      )}
    </div>
  );
}

function GoalCard({
  goal,
  habit,
  pct,
  facts,
  today,
  onOpen,
}: {
  goal: Goal;
  /** Habitude liée, s'il y en a une : elle prête sa couleur à la barre. */
  habit: Habit | undefined;
  pct: number;
  /** Ce que le pourcentage résume (cf. `goalFacts`). */
  facts: string | null;
  today: Date;
  onOpen: () => void;
}) {
  const remaining = daysRemaining(goal, today);
  const overdue = remaining < 0;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={onActivateKey(onOpen)}
      className={`flex flex-col rounded-card bg-surface p-4 md:min-h-[156px] md:p-5 ${clickableCard}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold leading-snug text-ink">{goal.title}</h2>
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted">
            {goal.category && <span>{goal.category}</span>}
            {/* « Moyenne » est la valeur de départ : la répéter partout ne classe rien. */}
            {goal.priority !== 'medium' && <span>Priorité {PRIORITY_LABEL[goal.priority]}</span>}
          </div>
        </div>
        <span className="shrink-0 text-3xl font-extrabold leading-none tracking-tighter text-ink">
          {formatPct(pct)}
        </span>
      </div>
      <div className="mt-auto pt-4">
        <ProgressBar pct={pct} {...(habit ? { color: habit.color } : {})} />
        <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm text-muted">
          {facts && <span>{facts}</span>}
          <span className={overdue ? 'font-semibold text-danger' : ''}>
          {overdue ? `En retard de ${plural(-remaining, 'jour')}` : `${plural(remaining, 'jour')} ${remaining < 2 ? 'restant' : 'restants'}`}
          </span>
        </div>
      </div>
    </div>
  );
}

function CompletedOrAbandonedSection({ goals, onOpenGoal }: { goals: Goal[]; onOpenGoal: (goal: Goal) => void }) {
  const [open, setOpen] = useState(false);

  if (goals.length === 0) return null;

  return (
    <div className="mt-2 flex flex-col gap-2">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-muted hover:text-ink"
      >
        <Icon name="archive" size={16} />
        <span>Terminés / abandonnés ({goals.length})</span>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} stroke={2} />
      </button>
      {open &&
        goals.map((goal) => (
          <div
            key={goal.id}
            role="button"
            tabIndex={0}
            onClick={() => onOpenGoal(goal)}
            onKeyDown={onActivateKey(() => onOpenGoal(goal))}
            className={`rounded-card bg-surface px-4 py-3 ${clickableCard}`}
          >
            <div className="text-base font-semibold text-ink">{goal.title}</div>
            <div className={`text-sm ${goal.status === 'completed' ? 'text-success' : 'text-muted'}`}>
              {goal.status === 'completed' ? 'Terminé' : 'Abandonné'}
            </div>
          </div>
        ))}
    </div>
  );
}
