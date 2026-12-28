import type { Habit, HabitLog } from '../../db/types.ts';
import * as journal from '../../hooks/useHabitLogs.ts';
import * as habits from '../../hooks/useHabits.ts';
import { rememberUndo } from '../../hooks/useUndo.ts';
import { showNotice } from '../../hooks/useNotice.ts';
import type { DayState } from '../../lib/dayState.ts';
import { trackingOf } from '../../lib/tracking.ts';
import { QuickEntrySheet } from '../habits/QuickEntrySheet.tsx';

/** Décide de ce qu'un jour a été ; « Annuler » le remet comme il était. */
export async function chooseDay(habit: Habit, date: Date, state: DayState, choice: habits.DayChoice): Promise<void> {
  await habits.setDay(habit.id, date, choice);
  if (trackingOf(habit).type !== 'BOOLEAN') return;
  const before = state === 'done' ? 'done' : state === 'paused' ? 'skipped' : 'open';
  if (before === choice) return;
  rememberUndo(() => {
    void habits.setDay(habit.id, date, before);
    showNotice({ message: `« ${habit.name} » : c’est annulé.`, seconds: 4 });
  });
}

/** La feuille d'un jour d'une habitude ordinaire (hors espace privé). */
export function PublicDaySheet({
  habit,
  log,
  date,
  state,
  streak,
  onClose,
}: {
  habit: Habit;
  log: HabitLog | undefined;
  date: Date;
  state: DayState;
  streak: number;
  onClose: () => void;
}) {
  const { id } = habit;
  return (
    <QuickEntrySheet
      habit={habit}
      todayLog={log}
      forDate={date}
      day={{ state, streak, onChoose: (choice) => chooseDay(habit, date, state, choice) }}
      actions={{
        setQuantityValue: (value, note) => journal.setQuantityValue(id, date, value, note),
        setNote: (note) => journal.setNote(id, date, note),
        startTimer: () => habits.startTimer(id),
        pauseTimer: () => habits.pauseTimer(id),
        resumeTimer: () => habits.resumeTimer(id),
        stopTimer: (note) => habits.stopTimer(id, note),
        cancelTimer: () => habits.cancelTimer(id),
        toggleChecklistItem: (itemId) => journal.toggleChecklistItem(id, date, itemId),
      }}
      onClose={onClose}
    />
  );
}
