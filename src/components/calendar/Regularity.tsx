import { useMemo } from 'react';
import { format, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import type { DayState } from '../../lib/dayState.ts';
import { dayLook, hasQuotaOn } from '../../lib/dayWords.ts';
import { dayKey } from '../../lib/frequency.ts';
import { pauseOn } from '../../lib/pauses.ts';
import { regularity } from '../../lib/regularity.ts';
import { isOver } from '../../lib/streaks.ts';
import { formatPct } from '../../lib/tracking.ts';
import { Icon } from '../ui/Icon.tsx';
import { Segmented } from '../ui/kit.tsx';

export type Period = 7 | 30 | 90;
const OPTIONS: { value: Period; label: string }[] = [
  { value: 7, label: '7 jours' },
  { value: 30, label: '30 jours' },
  { value: 90, label: '90 jours' },
];

export function PeriodChoice({ value, onChange }: { value: Period; onChange: (value: Period) => void }) {
  return (
    <div>
      <Segmented label="Période de progression" className="max-w-[420px]" options={OPTIONS} value={value} onChange={onChange} />
      <p className="mt-3 text-sm text-muted">Une colonne par jour</p>
    </div>
  );
}

/**
 * La régularité d'une habitude : son taux sur les jours terminés, puis une colonne par
 * jour jusqu'à aujourd'hui. Haute et verte : réalisée ; haute et pâle : prévue, non
 * réalisée ; au ras du sol : rien n'était attendu.
 */
export function RegularityCard({
  habit,
  entries,
  today,
  period,
  stateOf,
  title,
  onOpen,
  delta = 0,
}: {
  habit: Habit;
  entries: ReadonlyMap<string, HabitLog> | undefined;
  today: Date;
  period: Period;
  stateOf: (date: Date) => DayState;
  title: string;
  onOpen?: () => void;
  /** Écart en points avec la période d'avant. */
  delta?: number;
}) {
  const { pct, done, expected, unknown } = useMemo(() => regularity(habit, entries, today, period), [habit, entries, today, period]);
  const bars = useMemo(
    () =>
      Array.from({ length: period }, (_, i) => {
        const date = subDays(today, period - 1 - i);
        return { key: dayKey(date), look: dayLook(stateOf(date)) };
      }),
    [today, period, stateOf],
  );
  const quota = hasQuotaOn(habit, today);
  const facts =
    pct === null
      ? unknown > 0
        ? 'Données incomplètes'
        : isOver(today, habit)
          ? 'Terminée'
          : pauseOn(habit, dayKey(today))
            ? 'En pause'
            : 'Pas encore assez de jours terminés'
      : `${done}/${expected} ${expected > 1 ? 'jours' : 'jour'} ${quota ? (expected > 1 ? 'visés' : 'visé') : expected > 1 ? 'prévus' : 'prévu'}`;

  const content = (
    <>
      <span className="flex items-start justify-between gap-3 text-base font-bold leading-snug text-ink">
        <span className="min-w-0 break-words">{title}</span>
        <span className="flex shrink-0 items-center gap-2 tabular-nums">
          {pct !== null && formatPct(pct)}
          {onOpen && <Icon name="chevronRight" size={18} stroke={2.4} className="text-action-link" />}
        </span>
      </span>
      <span className="mt-0.5 block text-sm text-ink">
        {facts}
        {delta !== 0 && pct !== null && (
          <span className="text-muted"> · {Math.abs(delta)} {Math.abs(delta) > 1 ? 'points' : 'point'} de {delta > 0 ? 'plus' : 'moins'} qu’avant</span>
        )}
      </span>
      <span aria-hidden="true" className={`mt-3 flex h-11 items-end ${period === 90 ? 'gap-px' : period === 30 ? 'gap-[2.5px]' : 'gap-1'}`}>
        {bars.map(({ key, look }) => (
          <span
            key={key}
            className={`min-w-0 flex-1 rounded-[3px] ${look === 'done' ? 'h-full bg-progress' : look === 'not' ? 'h-full bg-surface-2' : 'h-1 bg-surface-2'}`}
          />
        ))}
      </span>
      <span className="mt-3 flex justify-between text-sm text-muted">
        <span>{format(subDays(today, period - 1), 'd MMM', { locale: fr })}</span>
        <span>Aujourd’hui</span>
      </span>
    </>
  );
  const box = 'block w-full min-w-0 rounded-card bg-surface p-4 text-left';
  return onOpen ? (
    <button type="button" onClick={onOpen} className={`${box} transition-shadow hover:shadow-[0_0_0_2px_var(--color-line)]`}>
      {content}
    </button>
  ) : (
    <section className={box}>{content}</section>
  );
}
