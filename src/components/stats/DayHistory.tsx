import { useMemo, useState } from 'react';
import { format, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import { setQuantityValue } from '../../hooks/useHabitLogs.ts';
import { leave } from '../../hooks/useUnsavedGuard.ts';
import type { DayState } from '../../lib/dayState.ts';
import { dayKey } from '../../lib/frequency.ts';
import { isOpenDay, firstCountedDay } from '../../lib/streaks.ts';
import { hasProgress } from '../../lib/tracking.ts';
import { DayCard, dayName } from '../calendar/DayCard.tsx';
import { PublicDaySheet, chooseDay } from '../calendar/PublicDaySheet.tsx';
import { EmptyState, IconButton, linkButton } from '../ui/kit.tsx';

/** Un jour, toutes ses habitudes, chacune à corriger sur place. */
export function DayHistory({
  habits,
  byHabit,
  today,
  stateOf,
  streakOf,
}: {
  habits: Habit[];
  byHabit: ReadonlyMap<string, ReadonlyMap<string, HabitLog>>;
  today: Date;
  stateOf: (habit: Habit, date: Date) => DayState;
  streakOf: (habit: Habit) => number;
}) {
  /** En écart de jours : à minuit, « hier » reste hier. */
  const [daysAgo, setDaysAgo] = useState(1);
  const [sheet, setSheet] = useState<string>();
  const date = useMemo(() => subDays(today, daysAgo), [today, daysAgo]);
  const key = dayKey(date);
  const shown = useMemo(
    () =>
      habits
        .filter((h) => {
          const entries = byHabit.get(h.id);
          const log = entries?.get(key);
          if (log && hasProgress(log)) return true;
          return !h.archived && key >= firstCountedDay(h, entries?.values()) && isOpenDay(date, h);
        })
        .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.createdAt.localeCompare(b.createdAt)),
    [habits, byHabit, key, date],
  );
  const go = (days: number) => leave(() => setDaysAgo(days));
  const name = dayName(date, today);
  const full = format(date, 'EEEE d MMMM', { locale: fr });
  const opened = shown.find((h) => h.id === sheet);

  return (
    <div className="mx-auto w-full max-w-[720px] md:mx-0">
      <div className="mb-4 flex items-center justify-between gap-2">
        <IconButton icon="chevronLeft" label="Jour précédent" onClick={() => go(daysAgo + 1)} className="text-ink hover:bg-pressed" />
        <div aria-live="polite" className="min-w-0 text-center">
          <h2 className="text-base font-bold leading-snug text-ink">{name}</h2>
          {daysAgo < 2 && <p className="text-sm text-muted first-letter:uppercase">{full}</p>}
        </div>
        <IconButton icon="chevronRight" label="Jour suivant" disabled={daysAgo === 0} onClick={() => go(daysAgo - 1)} className="text-ink hover:bg-pressed" />
      </div>
      {shown.length === 0 ? (
        <EmptyState>Aucune habitude ce jour-là.</EmptyState>
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map((habit) => {
            const state = stateOf(habit, date);
            return (
              <DayCard
                key={`${habit.id} ${key}`}
                habit={habit}
                log={byHabit.get(habit.id)?.get(key)}
                date={date}
                title={habit.name}
                state={state}
                streak={streakOf(habit)}
                actions={{
                  setValue: (value) => setQuantityValue(habit.id, date, value),
                  choose: (choice) => chooseDay(habit, date, state, choice),
                  openSheet: () => setSheet(habit.id),
                }}
              />
            );
          })}
        </div>
      )}
      {daysAgo > 7 && (
        <button type="button" className={`${linkButton} mt-3`} onClick={() => go(1)}>
          Revenir à hier
        </button>
      )}
      {opened && (
        <PublicDaySheet
          habit={opened}
          log={byHabit.get(opened.id)?.get(key)}
          date={date}
          state={stateOf(opened, date)}
          streak={streakOf(opened)}
          onClose={() => setSheet(undefined)}
        />
      )}
    </div>
  );
}
