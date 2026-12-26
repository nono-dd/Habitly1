import { memo, useId, useLayoutEffect, useRef, useState } from 'react';
import { addDays, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit } from '../../db/types.ts';
import { markedCellStyle } from '../../lib/color.ts';
import { DAY_STATE_LABELS } from '../../lib/dayState.ts';
import { dayKey } from '../../lib/frequency.ts';
import type { HeatCell, Heatmap } from '../../lib/heatmap.ts';

/** Ce que font les flèches : une colonne est une semaine, une ligne un jour. */
const STEPS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

/** « lundi 3 août 2026 : Fait ». Sans `format`, trop lent pour une année de cases. */
function describe(cell: HeatCell, row: number): string {
  const [year, month, day] = cell.date.split('-').map(Number) as [number, number, number];
  const weekday = fr.localize.day(((row + 1) % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6);
  const monthName = fr.localize.month((month - 1) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11);
  return `${weekday} ${day} ${monthName} ${year} : ${DAY_STATE_LABELS[cell.state]}`;
}

/**
 * Les semaines en colonnes, une case par jour.
 *
 * Une SEULE zone écoute, et non un bouton par jour : elle retrouve le jour touché, ce
 * qui rend l'ouverture bien plus rapide et ne laisse aucun trou entre les cases. Au
 * clavier, c'est aussi un seul arrêt : les flèches vont de jour en jour.
 */
export function HeatGrid({
  habit,
  heatmap,
  todayKey,
  onPick,
}: {
  habit: Habit;
  heatmap: Heatmap;
  todayKey: string;
  onPick: (date: string) => void;
}) {
  const { weeks, months } = heatmap;
  const id = useId();
  const [activeDate, setActiveDate] = useState(todayKey);
  const scroll = useRef<HTMLDivElement>(null);
  const cells = useRef<HTMLDivElement>(null);
  /** Ce qui reste à droite de la vue. À l'ouverture, rien : on montre les jours récents. */
  const toTheRight = useRef(0);

  // Déplier l'année ajoute des mois à gauche : on reste sur ceux qu'on regardait.
  useLayoutEffect(() => {
    const el = scroll.current;
    if (el) el.scrollLeft = el.scrollWidth - el.clientWidth - toTheRight.current;
  }, [weeks.length]);

  const dateAt = (week: number, row: number) => {
    const cell = weeks[week]?.days[row];
    return cell && cell.state !== 'future' ? cell.date : null;
  };

  function handleClick(e: React.MouseEvent) {
    const touched = (e.target as HTMLElement).closest<HTMLElement>('[data-date]');
    const box = cells.current!.getBoundingClientRect();
    // Entre deux cases, la plus proche : un doigt n'a pas à viser.
    const date = touched
      ? touched.dataset.date!
      : dateAt(
          Math.floor(((e.clientX - box.left) / box.width) * weeks.length),
          Math.floor(((e.clientY - box.top) / box.height) * 7),
        );
    if (!date || date > todayKey) return;
    setActiveDate(date);
    onPick(date);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPick(activeDate);
      return;
    }
    const step = STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    const next = dayKey(addDays(parseISO(activeDate), step));
    if (next > todayKey || next < weeks[0]!.days[0]!.date) return;
    setActiveDate(next);
    document.getElementById(`${id}-${next}`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  // Le jour actif peut sortir de la grille (année repliée) : on revient alors à aujourd'hui.
  let week = weeks.findIndex((w) => w.days.some((c) => c.date === activeDate));
  if (week === -1) week = weeks.length - 1;
  const row = Math.max(0, weeks[week]!.days.findIndex((c) => c.date === activeDate));

  return (
    <div
      ref={scroll}
      onScroll={(e) => {
        const el = e.currentTarget;
        toTheRight.current = el.scrollWidth - el.clientWidth - el.scrollLeft;
      }}
      className="scrollarea overflow-x-auto"
    >
      {/* 32 px par jour au doigt ; dès l'ordinateur, l'année tient en entier. */}
      <div className="min-w-(--span) xl:min-w-0" style={{ '--span': `${weeks.length * 32}px` } as React.CSSProperties}>
        <div aria-hidden="true" className="relative mb-1.5 h-4">
          {months.map((m) => (
            <span
              key={m.key}
              className="absolute text-2xs text-muted"
              style={{ left: `${(m.week / weeks.length) * 100}%` }}
            >
              {m.label}
            </span>
          ))}
        </div>
        <div
          ref={cells}
          role="grid"
          aria-label="Jours, une colonne par semaine"
          aria-activedescendant={`${id}-${weeks[week]!.days[row]!.date}`}
          tabIndex={0}
          onClick={handleClick}
          onKeyDown={handleKeyDown}
          // Une seule grille, dont la forme est connue d'avance : le navigateur n'a pas à
          // mesurer chaque case.
          className="group relative grid cursor-pointer grid-flow-col grid-rows-7 outline-none"
          style={{ aspectRatio: `${weeks.length} / 7`, gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
        >
          <Cells habit={habit} heatmap={heatmap} id={id} />
          {/* Le jour où l'on est, au clavier seulement. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute hidden rounded-mark pb-[3px] pr-[3px] group-focus-visible:block"
            style={{
              left: `${(week / weeks.length) * 100}%`,
              top: `${(row / 7) * 100}%`,
              width: `${100 / weeks.length}%`,
              height: `${100 / 7}%`,
            }}
          >
            <span className="block h-full rounded-mark outline-2 outline-ink" />
          </span>
        </div>
      </div>
    </div>
  );
}

/** À part et mémorisées : passer d'un jour à l'autre ne redessine pas l'année. */
const Cells = memo(function Cells({ habit, heatmap, id }: { habit: Habit; heatmap: Heatmap; id: string }) {
  return heatmap.weeks.map((week) => (
    <div key={week.key} role="row" className="contents">
      {week.days.map((cell, row) =>
        cell.state === 'future' ? (
          <span key={cell.key} />
        ) : (
          <span
            key={cell.key}
            id={`${id}-${cell.date}`}
            role="gridcell"
            data-date={cell.date}
            title={describe(cell, row)}
            className="mb-[3px] mr-[3px] rounded-mark hover:outline-2 hover:outline-ink"
            style={markedCellStyle(habit, cell)}
          />
        ),
      )}
    </div>
  ));
});
