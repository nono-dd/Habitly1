import { addDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit } from '../../db/types.ts';
import { isScheduledDay } from '../../lib/streaks.ts';
import { HabitTile, IconButton, clickableCard } from '../ui/kit.tsx';
import { Sheet } from '../ui/Sheet.tsx';

const DURATIONS: { days: number | null; label: string }[] = [
  { days: 1, label: 'Aujourd’hui seulement' },
  { days: 7, label: 'Une semaine' },
  { days: 14, label: 'Deux semaines' },
  { days: null, label: 'Sans date de fin' },
];

/** Durée d'une pause : un seul geste, la date de reprise sous les yeux. */
export function PauseSheet({
  habit,
  today,
  onPick,
  onClose,
}: {
  habit: Habit;
  today: Date;
  onPick: (days: number | null) => void;
  onClose: () => void;
}) {
  // Passer une journée où rien n'est prévu ne changerait rien.
  const durations = DURATIONS.filter((d) => d.days !== 1 || isScheduledDay(today, habit));
  return (
    <Sheet labelledBy="pause-titre" describedBy="pause-effet" onClose={onClose}>
      <div className="mb-4 flex items-center gap-3">
        <HabitTile habit={habit} />
        <h2 id="pause-titre" className="min-w-0 flex-1 text-lg font-extrabold leading-tight tracking-tight text-ink">
          Mettre « {habit.name} » en pause
        </h2>
        <IconButton icon="x" label="Fermer" onClick={onClose} />
      </div>
      <p id="pause-effet" className="mb-4 text-base text-muted">
        Rien n’est attendu pendant la pause : pas de rappel, et la série ne bouge pas.
      </p>
      <div className="flex flex-col gap-2">
        {durations.map(({ days, label }) => (
          <button
            key={label}
            onClick={() => onPick(days)}
            className={`flex min-h-14 flex-wrap items-center justify-between gap-x-3 rounded-card bg-surface px-4 py-3 text-left ${clickableCard}`}
          >
            <span className="text-base font-bold text-ink">{label}</span>
            <span className="text-sm text-muted">
              {days === null
                ? 'Tu reprends quand tu veux'
                : days === 1
                  ? 'Reprise demain'
                  : `Reprise le ${format(addDays(today, days), 'EEEE d MMMM', { locale: fr })}`}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
