import { useMemo, useState } from 'react';
import type { Goal, GoalPriority, Milestone, Measurement } from '../../db/types.ts';
import { useActiveGoals, useCompletedOrAbandonedGoals } from '../../hooks/useGoals.ts';
import { useAllMilestones } from '../../hooks/useMilestones.ts';
import { useAllMeasurements } from '../../hooks/useMeasurements.ts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { useAllLogs, groupLogsByHabit } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { goalProgress, daysRemaining, PRIORITY_COLOR } from '../../lib/goals.ts';
import { Icon } from '../ui/Icon.tsx';
import { onActivateKey } from '../ui/a11y.ts';
import { ChallengeSection } from './ChallengeSection.tsx';

interface GoalsScreenProps {
  onOpenGoal: (goal: Goal) => void;
  onCreate: () => void;
}

const PRIORITY_LABEL: Record<GoalPriority, string> = { low: 'Basse', medium: 'Moyenne', high: 'Haute' };

/** Écran Objectifs : liste des objectifs actifs (progression, jours restants,
 *  priorité) + section terminés/abandonnés repliable, façon ArchivedSection. */
export function GoalsScreen({ onOpenGoal, onCreate }: GoalsScreenProps) {
  const goals = useActiveGoals();
  const milestones = useAllMilestones();
  const measurements = useAllMeasurements();
  const habits = useActiveHabits();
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

  const loading = goals === undefined || milestones === undefined || measurements === undefined;

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-4 pt-6 backdrop-blur-xl">
        <h1 className="font-display text-[25px] font-semibold tracking-tight text-ink">Objectifs</h1>
        <div className="mt-0.5 text-[13px] text-muted">
          {goals ? `${goals.length} actif${goals.length > 1 ? 's' : ''}` : ' '}
        </div>
      </header>

      <div className="flex flex-col gap-3 px-[18px] pb-7 pt-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-faint">Chargement…</p>
        ) : goals.length === 0 ? (
          <div className="rounded-[18px] border border-dashed border-line py-12 text-center text-sm text-faint">
            Aucun objectif. Touche « Nouvel objectif » pour commencer.
          </div>
        ) : (
          // Cadre élargi (md) : les fiches d'objectif passent sur deux colonnes ;
          // le reste de l'écran (création, défis, terminés) garde la pleine largeur.
          <div className="grid gap-3 md:grid-cols-2">
            {goals.map((goal) => {
              const habit = goal.tracking.type === 'QUALITATIVE' ? habitsById.get(goal.tracking.habitId) : undefined;
              const habitLogs = habit ? logsByHabit.get(habit.id) ?? [] : [];
              const pct = goalProgress(goal, {
                milestones: milestonesByGoal.get(goal.id) ?? [],
                measurements: measurementsByGoal.get(goal.id) ?? [],
                habit,
                habitLogs,
                today,
              });
              return (
                <GoalCard key={goal.id} goal={goal} pct={pct} today={today} onOpen={() => onOpenGoal(goal)} />
              );
            })}
          </div>
        )}

        <button
          onClick={onCreate}
          className="mt-1 flex items-center justify-center gap-2 rounded-xl border border-dashed border-line py-3 text-sm font-medium text-muted hover:text-ink"
        >
          <Icon name="plus" size={16} />
          Nouvel objectif
        </button>

        {/* Les logs lui sont passés, pas relus : deux `useAllLogs` sur le même
            écran, c'est deux relectures de toute la table à chaque check-in. */}
        <ChallengeSection logsByHabit={logsByHabit} />

        <CompletedOrAbandonedSection onOpenGoal={onOpenGoal} />
      </div>
    </div>
  );
}

function GoalCard({
  goal,
  pct,
  today,
  onOpen,
}: {
  goal: Goal;
  pct: number;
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
      className="flex cursor-pointer flex-col gap-3 rounded-[18px] border border-line bg-surface px-[17px] py-[15px]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[15px] font-medium text-ink">{goal.title}</div>
          {goal.category && <div className="mt-0.5 text-xs text-faint">{goal.category}</div>}
        </div>
        <span
          className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium"
          style={{
            color: PRIORITY_COLOR[goal.priority],
            borderColor: `${PRIORITY_COLOR[goal.priority]}55`,
            background: `${PRIORITY_COLOR[goal.priority]}1A`,
          }}
        >
          {PRIORITY_LABEL[goal.priority]}
        </span>
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-[#23262E]">
        <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
      </div>

      <div className="flex items-center justify-between text-xs text-faint">
        <span className="font-mono text-muted">{pct}%</span>
        <span className={overdue ? 'text-[#E0709A]' : ''}>
          {overdue ? `En retard de ${Math.abs(remaining)} j` : `${remaining} j restants`}
        </span>
      </div>
    </div>
  );
}

function CompletedOrAbandonedSection({ onOpenGoal }: { onOpenGoal: (goal: Goal) => void }) {
  const goals = useCompletedOrAbandonedGoals();
  const [open, setOpen] = useState(false);

  if (!goals || goals.length === 0) return null;

  return (
    <div className="mt-2 flex flex-col gap-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 self-start text-xs font-medium text-faint hover:text-muted"
      >
        <Icon name="archive" size={14} />
        Terminés / abandonnés ({goals.length}) {open ? '▾' : '▸'}
      </button>
      {open &&
        goals.map((goal) => (
          <div
            key={goal.id}
            role="button"
            tabIndex={0}
            onClick={() => onOpenGoal(goal)}
            onKeyDown={onActivateKey(() => onOpenGoal(goal))}
            className="flex cursor-pointer items-center gap-3.5 rounded-[18px] border border-line bg-surface/60 px-[15px] py-[11px] opacity-70"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-ink">{goal.title}</div>
              <div className="mt-0.5 text-xs text-faint">{goal.status === 'completed' ? 'Terminé' : 'Abandonné'}</div>
            </div>
          </div>
        ))}
    </div>
  );
}
