import { useMemo } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';
import { useAllChallenges } from '../../hooks/useChallenges.ts';
import { challengeProgress, sortChallenges } from '../../lib/challenges.ts';
import { plural } from '../../lib/tracking.ts';
import { ProgressBar } from '../ui/kit.tsx';
import type { WeekStripDay } from './homeTypes.ts';

/** Le jour affiché en grand : le compte, et la journée qui se colorie. */
export function DayCard({
  title,
  day,
}: {
  title: string;
  day: WeekStripDay;
}) {
  const done = day.cells.filter((c) => c.done).length;
  return (
    <section className="hidden rounded-card bg-surface p-5 xl:block">
      <h2 className="text-sm font-semibold text-muted">{title}</h2>
      <p className="mt-2 text-5xl titre leading-none text-ink">
        {day.cells.length === 0 ? (
          'Libre'
        ) : (
          <>
            {done}
            <span className="ml-2 text-xl font-bold tracking-tight text-muted">sur {day.cells.length}</span>
          </>
        )}
      </p>
      <div className="mt-5 flex h-12 gap-1 overflow-hidden rounded-chip" aria-hidden="true">
        {day.cells.map((c) => (
          <span
            key={c.id}
            className="min-w-0 flex-1 transition-colors duration-300"
            style={{ background: c.done ? 'var(--color-progress)' : 'var(--color-surface-2)' }}
          />
        ))}
      </div>
    </section>
  );
}

/** Défis du mois en cours — un rappel de l'écran Objectifs, sur grand écran seulement. */
export function OngoingChallenges({
  habits,
  logsByHabit,
  today,
}: {
  habits: Habit[];
  logsByHabit: Map<string, HabitLog[]>;
  today: Date;
}) {
  const challenges = useAllChallenges();
  const ongoing = useMemo(() => {
    const byId = new Map(habits.map((h) => [h.id, h]));
    return sortChallenges(challenges ?? [], today).flatMap((c) => {
      const habit = byId.get(c.habitId);
      if (!habit) return [];
      const progress = challengeProgress(c, habit, logsByHabit.get(c.habitId) ?? [], today);
      return progress.status === 'ongoing' ? [{ id: c.id, habit, progress }] : [];
    });
  }, [challenges, habits, logsByHabit, today]);

  if (ongoing.length === 0) return null;
  return (
    <section className="hidden rounded-card bg-surface p-5 xl:block">
      <h2 className="text-sm font-semibold text-muted">Défis du mois</h2>
      <ul className="mt-3 flex flex-col gap-4">
        {ongoing.map(({ id, habit, progress }) => (
          <li key={id}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-semibold text-ink">{habit.name}</span>
              <span className="shrink-0 text-muted">
                {progress.done} / {plural(progress.target, 'jour')}
              </span>
            </div>
            <ProgressBar pct={progress.pct} />
          </li>
        ))}
      </ul>
    </section>
  );
}
