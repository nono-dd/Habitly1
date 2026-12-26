import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import { groupLogDates, useAllLogs } from '../../hooks/useHabitLogs.ts';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { useToday } from '../../hooks/useToday.ts';
import { streakUnit } from '../../lib/streaks.ts';
import { formatNumber, formatPct, plural, unitFor } from '../../lib/tracking.ts';
import { buildYearRecap, recapYears, type YearRecap } from '../../lib/yearRecap.ts';
import { BackHeader, EmptyState, HabitTile, IconButton, pageWidth } from '../ui/kit.tsx';
import { Waiting } from '../ui/Waiting.tsx';
import { dayShade } from './shade.ts';

const monthName = (month: number, style: 'MMM' | 'MMMM') =>
  format(new Date(2026, month, 1), style, { locale: fr });

/** « 12 fois », « 1 204 fois » : « fois » ne prend jamais de marque de pluriel. */
const times = (n: number) => `${formatNumber(n)} fois`;

/** Bilan d'une année : tous ses jours d'un coup d'œil, puis ce qui l'a remplie. */
export function YearScreen({
  startYear,
  parent,
  onBack,
}: {
  startYear?: number | undefined;
  parent: string;
  onBack: () => void;
}) {
  const habits = useAllHabits();
  const logs = useAllLogs();
  const badges = useEarnedBadges();
  const today = useToday();
  const [year, setYear] = useState(startYear ?? today.getFullYear());

  const years = useMemo(() => recapYears(habits ?? [], logs ?? [], today), [habits, logs, today]);
  const recap = useMemo(
    () => (habits && logs && badges ? buildYearRecap(habits, groupLogDates(logs), badges, year, today) : undefined),
    [habits, logs, badges, year, today],
  );

  return (
    <div>
      <BackHeader title={`Ton année ${year}`} parent={parent} onBack={onBack}>
        <div className="-mr-1 flex">
          <IconButton
            icon="chevronLeft"
            label="Année précédente"
            disabled={year <= years[0]!}
            onClick={() => setYear(year - 1)}
          />
          <IconButton
            icon="chevronRight"
            label="Année suivante"
            disabled={year >= today.getFullYear()}
            onClick={() => setYear(year + 1)}
          />
        </div>
      </BackHeader>
      <div className={`${pageWidth} pb-10 pt-5 md:pt-8`}>
        {recap === undefined ? (
          <Waiting />
        ) : recap === null ? (
          <EmptyState>Rien de coché en {year}.</EmptyState>
        ) : (
          <Recap recap={recap} current={year === today.getFullYear()} />
        )}
      </div>
    </div>
  );
}

function Recap({ recap, current }: { recap: YearRecap; current: boolean }) {
  const { longest, bestMonth } = recap;
  const most = recap.habits[0]!.done;
  const facts = [
    longest && {
      label: 'Plus longue série',
      value: `${longest.streak} ${streakUnit(longest.habit, longest.streak)}`,
      detail: longest.habit.name,
    },
    recap.perfectDays > 0 && {
      label: recap.perfectDays > 1 ? 'Jours parfaits' : 'Jour parfait',
      value: formatNumber(recap.perfectDays),
      detail: 'Tout ce qui était prévu, fait',
    },
    bestMonth !== null && {
      label: 'Mois le mieux tenu',
      value: monthName(bestMonth, 'MMMM'),
      detail: `${formatPct(recap.months[bestMonth]!.pct!)} de ce qui était prévu`,
    },
    recap.badges > 0 && {
      label: recap.badges > 1 ? 'Badges gagnés' : 'Badge gagné',
      value: formatNumber(recap.badges),
      detail: 'À revoir dans Réussites',
    },
  ].filter((f) => !!f);

  return (
    <div className="flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start xl:gap-x-12">
      <div className="flex flex-col gap-6">
        <div>
          <p className="text-7xl font-extrabold leading-[0.85] tracking-tighter text-ink md:text-8xl">
            {formatNumber(recap.done)}
          </p>
          <p className="mt-3 text-base text-muted">
            {recap.done > 1 ? 'habitudes cochées' : 'habitude cochée'}, sur {plural(recap.activeDays, 'jour')}{' '}
            {current ? 'depuis janvier' : 'dans l’année'}.
          </p>
        </div>
        <YearGrid recap={recap} />
      </div>

      <div className="flex flex-col gap-8">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-6">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-sm text-muted">{f.label}</dt>
              <dd className="mt-1">
                <span className="block text-2xl font-extrabold leading-tight tracking-tight text-ink first-letter:uppercase">
                  {f.value}
                </span>
                <span className="mt-0.5 block break-words text-sm text-muted">{f.detail}</span>
              </dd>
            </div>
          ))}
        </dl>

        <section>
          <h2 className="text-lg font-extrabold tracking-tight text-ink">Ce que tu as fait le plus</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {recap.habits.map(({ habit, done, total }) => (
              <li
                key={habit.id}
                className="relative isolate flex min-h-16 items-center gap-3 overflow-hidden rounded-card bg-surface px-3.5 py-2.5"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 -z-10"
                  style={{
                    width: `${(done / most) * 100}%`,
                    background: `color-mix(in srgb, ${habit.color} 32%, var(--color-surface))`,
                  }}
                />
                <HabitTile habit={habit} size={36} />
                <span className="min-w-0 flex-1 text-ink">
                  <span className="block break-words text-base font-bold leading-snug">{habit.name}</span>
                  <span className="block text-sm">
                    {[times(done), total && `${formatNumber(total.value)} ${unitFor(total.value, total.unit)}`]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/** Un mois par ligne, un jour par case : l'année tient sur la largeur d'un téléphone. */
function YearGrid({ recap }: { recap: YearRecap }) {
  return (
    <div className="rounded-card bg-surface p-3.5 sm:p-5">
      <ul className="flex flex-col gap-1 sm:gap-1.5">
        {recap.months.map(({ pct, days }, month) => (
          <li key={month} className="flex items-center gap-1.5 sm:gap-3">
            <span className="sr-only">
              {monthName(month, 'MMMM')} : {pct === null ? 'rien de prévu' : `${formatPct(pct)} tenu`}
            </span>
            <span aria-hidden="true" className="w-9 shrink-0 text-xs text-muted sm:w-11 sm:text-sm">
              {monthName(month, 'MMM')}
            </span>
            <span
              aria-hidden="true"
              className="grid min-w-0 flex-1 gap-px sm:gap-[3px]"
              style={{ gridTemplateColumns: 'repeat(31, minmax(0, 1fr))' }}
            >
              {days.map((d) => (
                <span
                  key={d.key}
                  title={d.ratio === null ? undefined : `${format(new Date(`${d.key}T12:00`), 'd MMMM', { locale: fr })} : ${formatPct(d.ratio)}`}
                  className="aspect-square rounded-[2px] sm:rounded-mark"
                  style={d.ratio === null ? { boxShadow: 'inset 0 0 0 1px var(--color-surface-2)' } : { background: dayShade(d.ratio) }}
                />
              ))}
            </span>
            <span aria-hidden="true" className="w-9 shrink-0 text-right text-xs font-semibold text-ink sm:w-12 sm:text-sm">
              {pct === null ? '' : formatPct(pct)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted">Une case par jour, vide quand rien n’était prévu. Plus elle est marquée, plus la journée a été tenue.</p>
    </div>
  );
}
