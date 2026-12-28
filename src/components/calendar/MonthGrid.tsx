import { useMemo, useState } from 'react';
import { addMonths, format, startOfMonth } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { DayState } from '../../lib/dayState.ts';
import { dayLook, dayVerdict } from '../../lib/dayWords.ts';
import { dayKey, WEEKDAYS_ORDERED, WEEKDAY_INITIALS } from '../../lib/frequency.ts';
import { buildMonthCalendar } from '../../lib/heatmap.ts';
import { Icon } from '../ui/Icon.tsx';
import { IconButton } from '../ui/kit.tsx';

/** Le mois d'une habitude, un bouton par jour passé. Le jour choisi se lit dessous. */
export function MonthGrid({
  today,
  stateOf,
  quota,
  selected,
  onSelect,
}: {
  today: Date;
  stateOf: (date: Date) => DayState;
  /** Rythme libre : un jour sans rien n'y est pas un oubli. */
  quota: boolean;
  selected: Date;
  onSelect: (date: Date) => void;
}) {
  const [month, setMonth] = useState(() => startOfMonth(selected));
  const { weeks, monthLabel } = useMemo(() => buildMonthCalendar(month, () => null, today), [month, today]);
  const todayKey = dayKey(today);
  const selectedKey = dayKey(selected);
  const shown = weeks.filter((w) => w.days.some((d) => d.inMonth));
  const looks = new Set(shown.flatMap((w) => w.days.filter((d) => d.inMonth && d.key <= todayKey).map((d) => dayLook(stateOf(d.date)))));

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <IconButton icon="chevronLeft" label="Mois précédent" onClick={() => setMonth(addMonths(month, -1))} className="text-ink hover:bg-pressed" />
        <h2 aria-live="polite" className="titre text-lg text-ink">{monthLabel}</h2>
        <IconButton
          icon="chevronRight"
          label="Mois suivant"
          disabled={dayKey(addMonths(month, 1)) > todayKey}
          onClick={() => setMonth(addMonths(month, 1))}
          className="text-ink hover:bg-pressed"
        />
      </div>
      <div className="-mx-2 grid grid-cols-7 gap-1 md:mx-0">
        {WEEKDAYS_ORDERED.map((wd) => (
          <span key={wd} aria-hidden="true" className="pb-1 text-center text-sm text-muted">{WEEKDAY_INITIALS[wd]}</span>
        ))}
        {shown.flatMap((w) => w.days).map((day) => {
          if (!day.inMonth) return <span key={day.key} />;
          const number = day.date.getDate();
          if (day.key > todayKey) {
            return <span key={day.key} className="flex h-12 items-center justify-center text-base text-muted">{number}</span>;
          }
          const state = stateOf(day.date);
          const look = dayLook(state);
          return (
            <button
              key={day.key}
              type="button"
              aria-pressed={day.key === selectedKey}
              aria-label={`${format(day.date, 'EEEE d MMMM yyyy', { locale: fr })} : ${dayVerdict(state, quota)}`}
              onClick={() => onSelect(day.date)}
              className={`flex h-12 flex-col items-center justify-center rounded-[14px] text-base font-semibold leading-tight text-ink ${
                look === 'done'
                  ? 'bg-progress'
                  : look === 'not'
                    ? 'bg-surface-2'
                    : look === 'skipped'
                      ? 'border-2 border-control'
                      : 'hover:bg-pressed'
              } ${day.key === selectedKey ? 'outline-2 outline-offset-2 outline-action-primary' : ''}`}
            >
              {number}
              {look === 'done' && <Icon name="check" size={14} stroke={3} />}
              {state === 'frozen' && <Icon name="snowflake" size={12} stroke={2.4} />}
              {state === 'unknown' && <span aria-hidden="true" className="text-xs leading-none">?</span>}
            </button>
          );
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
        {looks.has('done') && (
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="flex size-[18px] items-center justify-center rounded-[5px] bg-progress text-ink"><Icon name="check" size={12} stroke={3.4} /></span>
            Réalisée
          </li>
        )}
        {looks.has('not') && (
          <li className="flex items-center gap-2"><span aria-hidden="true" className="size-[18px] rounded-[5px] bg-surface-2" />Non réalisée</li>
        )}
        {looks.has('none') && <li>Sans fond : {quota ? 'pas ce jour-là' : 'pas prévue'}</li>}
        {looks.has('skipped') && (
          <li className="flex items-center gap-2"><span aria-hidden="true" className="size-[18px] rounded-[5px] border-2 border-control" />Ignorée</li>
        )}
      </ul>
    </div>
  );
}
