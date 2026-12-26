import { useState } from 'react';
import { format, isSameYear, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { HabitLog } from '../../db/types.ts';
import { dayKey } from '../../lib/frequency.ts';
import { plural } from '../../lib/tracking.ts';

/** Notes montrées d'emblée : les plus récentes. */
const SHOWN = 4;

/** Toutes les notes d'une habitude au même endroit ; en toucher une ouvre son jour. */
export function HabitNotes({
  logs,
  today,
  onOpenDay,
}: {
  logs: HabitLog[];
  today: Date;
  onOpenDay: (date: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const todayKey = dayKey(today);
  const notes = logs.filter((l) => l.note).sort((a, b) => (a.date < b.date ? 1 : -1));
  const shown = showAll ? notes : notes.slice(0, SHOWN);

  const label = (date: string) =>
    date === todayKey
      ? 'Aujourd’hui'
      : format(parseISO(date), isSameYear(parseISO(date), today) ? 'EEEE d MMMM' : 'd MMMM yyyy', { locale: fr });

  return (
    <section className="rounded-card bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold tracking-tight text-ink">Notes</h2>
        {notes[0]?.date !== todayKey && (
          <button
            onClick={() => onOpenDay(todayKey)}
            className="min-h-11 rounded-chip bg-surface-2 px-4 text-sm font-semibold text-ink"
          >
            Ajouter une note
          </button>
        )}
      </div>
      {notes.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Un mot sur ta journée, que l’habitude soit faite ou non.</p>
      ) : (
        <ul className="mt-1">
          {shown.map((l, i) => (
            <li key={l.id} className={i > 0 ? 'border-t border-line' : ''}>
              <button
                onClick={() => onOpenDay(l.date)}
                className="block min-h-11 w-full py-2.5 text-left hover:opacity-80"
              >
                <span className="block text-sm text-muted first-letter:uppercase">{label(l.date)}</span>
                <span className="block break-words text-base text-ink">{l.note}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {notes.length > SHOWN && (
        <button
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="min-h-11 text-sm font-semibold text-muted underline decoration-control underline-offset-4 hover:text-ink"
        >
          {showAll ? 'Voir moins' : `Voir les ${plural(notes.length, 'note')}`}
        </button>
      )}
    </section>
  );
}
