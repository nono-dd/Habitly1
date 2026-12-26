import type { Goal, Habit, HabitLog } from '../../db/types.ts';
import { useGoalsOfHabit } from '../../hooks/useGoals.ts';
import { useAllMeasurements } from '../../hooks/useMeasurements.ts';
import { goalFacts, goalProgress } from '../../lib/goals.ts';
import { formatPct } from '../../lib/tracking.ts';
import { ProgressBar } from '../ui/kit.tsx';

/** Les objectifs que cette habitude fait avancer ; en toucher un l'ouvre. */
export function HabitGoals({
  habit,
  logs,
  today,
  onOpen,
}: {
  habit: Habit;
  logs: HabitLog[];
  today: Date;
  onOpen: (goal: Goal) => void;
}) {
  const goals = useGoalsOfHabit(habit.id);
  const measurements = useAllMeasurements();
  if (!goals?.length || !measurements) return null;

  return (
    <section className="rounded-card bg-surface p-4">
      <h2 className="text-lg font-extrabold tracking-tight text-ink">
        {goals.length > 1 ? 'Ses objectifs' : 'Son objectif'}
      </h2>
      {goals.map((goal, i) => {
        const context = {
          milestones: [],
          measurements: measurements.filter((m) => m.goalId === goal.id),
          habit,
          habitLogs: logs,
          today,
        };
        const pct = goalProgress(goal, context);
        return (
          <button
            key={goal.id}
            onClick={() => onOpen(goal)}
            className={`block w-full py-3 text-left hover:opacity-80 ${i > 0 ? 'border-t border-line' : ''}`}
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 text-base font-semibold text-ink">{goal.title}</span>
              <span className="text-xl font-extrabold tracking-tight text-ink">{formatPct(pct)}</span>
            </span>
            <span className="mt-2 block">
              <ProgressBar pct={pct} color={habit.color} />
            </span>
            <span className="mt-2 block text-sm text-muted">{goalFacts(goal, context)}</span>
          </button>
        );
      })}
    </section>
  );
}
