import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, Weekday } from '../../db/types.ts';
import { WEEKDAY_INITIALS } from '../../lib/frequency.ts';
import { PaintedRow } from '../habits/HabitRow.tsx';
import type { HabitMeta, WeekStripDay } from './homeTypes.ts';

/** Jours calculés pour le tableau ; la place décide combien on en montre. */
export const TABLE_DAYS = 21;

/*
 * Une semaine, deux ou trois selon la largeur du TABLEAU (et non de l'écran : la
 * colonne de droite et la barre latérale lui en prennent une part variable).
 * Chaque ligne est sa propre grille — le glisser-déposer déplace des lignes
 * entières — d'où un gabarit identique partout pour que les colonnes s'alignent.
 */
const columns =
  'grid grid-cols-[minmax(330px,1.5fr)_repeat(7,minmax(32px,1fr))_48px] ' +
  '@min-[800px]:grid-cols-[minmax(330px,1.5fr)_repeat(14,minmax(28px,1fr))_48px] ' +
  '@min-[1160px]:grid-cols-[minmax(372px,1.5fr)_repeat(21,minmax(32px,1fr))_60px] ';

function dayVisibility(index: number): string {
  if (index < 7) return 'hidden @min-[1160px]:flex';
  if (index < 14) return 'hidden @min-[800px]:flex';
  return 'flex';
}

/**
 * En-tête du tableau : les jours. Joue sur grand écran le rôle de la bande de
 * semaine du téléphone — cliquer un jour l'affiche.
 */
export function HabitTableHead({
  days,
  selectedKey,
  onSelect,
}: {
  days: WeekStripDay[];
  selectedKey: string;
  onSelect: (index: number) => void;
}) {
  return (
    // Enfant direct du bloc qui contient la liste, sinon `sticky` n'a pas de course.
    // Collé sous l'en-tête de page (72 px + filet) : on sait toujours quel jour on coche.
    <div className={`${columns} sticky top-[73px] z-10 mt-2 bg-frame py-2 pr-2`}>
      <span />
      {days.map((day, index) => {
        const selected = day.key === selectedKey;
        const done = day.cells.filter((c) => c.done).length;
        return (
          <button
            key={day.key}
            onClick={() => onSelect(index)}
            aria-pressed={selected}
            aria-label={`Voir le ${format(day.date, 'EEEE d MMMM', { locale: fr })}, ${done} sur ${day.cells.length}`}
            className={`${dayVisibility(index)} mx-0.5 min-h-11 flex-col items-center justify-center rounded-chip leading-tight transition-colors ${
              selected ? 'bg-ink text-frame' : 'text-muted hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <span className="text-xs">{WEEKDAY_INITIALS[day.date.getDay() as Weekday]}</span>
            <span className="text-sm font-bold">{day.date.getDate()}</span>
          </button>
        );
      })}
      <span className="self-center text-right text-xs font-medium text-muted">Série</span>
    </div>
  );
}

/** Une habitude : sa ligne peinte du jour choisi, puis ses derniers jours, cliquables. */
export function HabitTableRow({
  habit,
  meta,
  selectedKey,
  onToggle,
  onToggleDay,
  onOpen,
  onOpenNote,
}: {
  habit: Habit;
  meta: HabitMeta;
  selectedKey: string;
  onToggle: () => void;
  onToggleDay: (date: Date) => void;
  onOpen: () => void;
  onOpenNote: () => void;
}) {
  return (
    <div className={`${columns} h-full items-stretch rounded-card bg-surface pr-2`}>
      <div className="min-w-0 pr-2">
        <PaintedRow
          habit={habit}
          done={meta.done}
          // La série a sa colonne : la ligne garde la place pour la fréquence ou l'avancement.
          streak={0}
          weekLabel={meta.weekLabel}
          log={meta.dayLog}
          onToggle={onToggle}
          onOpen={onOpen}
          onOpenNote={onOpenNote}
        />
      </div>
      {meta.week.map((day, index) => (
        <button
          key={day.key}
          onClick={() => onToggleDay(day.date)}
          aria-pressed={day.complete}
          aria-label={`${day.complete ? 'Modifier' : 'Compléter'} ${habit.name}, ${format(day.date, 'EEEE d MMMM', { locale: fr })}`}
          className={`${dayVisibility(index)} group items-center justify-center px-[3px] ${
            day.key === selectedKey ? 'bg-frame/70' : ''
          }`}
        >
          <DayCell habit={habit} day={day} />
        </button>
      ))}
      <span className="flex items-center justify-end text-base font-extrabold tracking-tight text-ink">
        {meta.streak > 0 ? meta.streak : <span className="font-medium text-faint">0</span>}
      </span>
    </div>
  );
}

/** Pleine = faite ; remplie à mi-hauteur = entamée ; un point = rien de prévu. */
function DayCell({ habit, day }: { habit: Habit; day: HabitMeta['week'][number] }) {
  if (!day.due && !day.complete && day.pct === 0) {
    return (
      <span className="flex h-9 w-full max-w-11 items-center justify-center rounded-[8px] group-hover:bg-surface-2">
        <span className="h-1.5 w-1.5 rounded-full bg-control opacity-50" />
      </span>
    );
  }
  return (
    <span className="relative block h-9 w-full max-w-11 overflow-hidden rounded-[8px] bg-surface-2 transition-shadow group-hover:shadow-[0_0_0_2px_var(--color-ink)]">
      <span
        className="absolute inset-x-0 bottom-0 transition-[height] duration-300"
        style={{
          height: `${day.complete ? 100 : day.pct}%`,
          background: day.complete
            ? habit.color
            : `color-mix(in srgb, ${habit.color} 45%, var(--color-surface-2))`,
        }}
      />
    </span>
  );
}
