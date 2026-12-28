import { useMemo, useState } from 'react';
import { parseISO, subDays } from 'date-fns';
import type { Habit, HabitLog } from '../../db/types.ts';
import { leave } from '../../hooks/useUnsavedGuard.ts';
import type { DayState } from '../../lib/dayState.ts';
import { hasQuotaOn } from '../../lib/dayWords.ts';
import { dayKey } from '../../lib/frequency.ts';
import { firstCountedDay } from '../../lib/streaks.ts';
import { DayCard, dayName, type DayActions } from './DayCard.tsx';
import { MonthGrid } from './MonthGrid.tsx';
import { PeriodChoice, RegularityCard, type Period } from './Regularity.tsx';

/** Le mois, le jour choisi à corriger, la régularité : une habitude vue dans le temps. */
export function HabitCalendar({
  habit,
  byDate,
  today,
  stateOf,
  streak,
  canSkip = true,
  actionsOn,
}: {
  habit: Habit;
  byDate: ReadonlyMap<string, HabitLog>;
  today: Date;
  stateOf: (date: Date) => DayState;
  streak: number;
  canSkip?: boolean;
  actionsOn: (date: Date, state: DayState) => DayActions;
}) {
  const [period, setPeriod] = useState<Period>(30);
  // Hier, plutôt qu'une journée encore en cours ; aujourd'hui pour une habitude née du matin.
  const [picked, setPicked] = useState(() => {
    const yesterday = dayKey(subDays(today, 1));
    return yesterday >= firstCountedDay(habit, byDate.values()) ? yesterday : dayKey(today);
  });
  const date = useMemo(() => parseISO(picked), [picked]);
  const state = stateOf(date);

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <MonthGrid
        today={today}
        stateOf={stateOf}
        quota={hasQuotaOn(habit, today)}
        selected={date}
        onSelect={(next) => leave(() => setPicked(dayKey(next)))}
      />
      <DayCard
        key={picked}
        habit={habit}
        log={byDate.get(picked)}
        date={date}
        title={dayName(date, today)}
        state={state}
        streak={streak}
        canSkip={canSkip}
        actions={actionsOn(date, state)}
      />
      <div className="flex flex-col gap-4">
        <PeriodChoice value={period} onChange={setPeriod} />
        <RegularityCard title="Régularité" habit={habit} entries={byDate} today={today} period={period} stateOf={stateOf} />
      </div>
    </div>
  );
}
