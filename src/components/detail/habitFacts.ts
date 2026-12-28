import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import { describeTracking } from '../../lib/dayWords.ts';
import { dayKey, describeEnd, describeFrequency } from '../../lib/frequency.ts';
import { MOMENT_LABELS } from '../../lib/moments.ts';
import { pauseOn } from '../../lib/pauses.ts';
import { describePeriod, isOver, isScheduledDay, nextTime } from '../../lib/streaks.ts';
import { formatNumber, isDayComplete, unitFor } from '../../lib/tracking.ts';
import { quickStep } from '../today/HabitCard.tsx';

/** Ce qu'on a réglé pour une habitude, en clair. */
export function habitFacts(habit: Habit, byDate: ReadonlyMap<string, HabitLog>, today: Date): (readonly [string, string])[] {
  const todayKey = dayKey(today);
  const pause = pauseOn(habit, todayKey);
  // Ces dates-là ne se devinent pas ; un jour de la semaine, si.
  const due = isScheduledDay(today, habit) && !isDayComplete(habit, byDate.get(todayKey));
  const next = habit.frequency.type === 'EVERY_N_DAYS' && !due ? nextTime(today, habit) : null;
  const step = quickStep(habit);
  const unit = habit.tracking?.type === 'QUANTITY' ? habit.tracking.unit : '';
  const state = habit.archived
    ? 'Archivée'
    : pause
      ? pause.until
        ? `En pause jusqu’au ${format(parseISO(pause.until), 'EEEE d MMMM', { locale: fr })}`
        : 'En pause'
      : isOver(today, habit)
        ? 'Terminée'
        : 'Active';
  return [
    ['Mode de suivi', describeTracking(habit)],
    ['Fréquence', [describeFrequency(habit.frequency), describePeriod(habit, byDate, today, today)].filter(Boolean).join(', ')],
    ...(next ? [['Prochaine fois', format(next, 'EEEE d MMMM', { locale: fr })] as const] : []),
    ...(step ? [['Raccourci d’ajout', `+${formatNumber(step)} ${unitFor(step, unit)}`] as const] : []),
    ...(habit.moment ? [['Moment de la journée', MOMENT_LABELS[habit.moment]] as const] : []),
    ...(habit.reminderTime ? [['Rappel', habit.reminderTime] as const] : []),
    ...(habit.endDate ? [['Fin', describeEnd(habit.endDate, todayKey)] as const] : []),
    ...(habit.category ? [['Catégorie', habit.category] as const] : []),
    ['État', state],
  ];
}
