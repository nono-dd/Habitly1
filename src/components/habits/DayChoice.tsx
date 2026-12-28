import type { Habit } from '../../db/types.ts';
import type { DayChoice } from '../../hooks/useHabits.ts';
import { DAY_STATE_LABELS, type DayState } from '../../lib/dayState.ts';
import { streakUnit } from '../../lib/streaks.ts';
import { trackingOf } from '../../lib/tracking.ts';
import { secondaryButton } from '../ui/kit.tsx';

/** Ce que l'état d'un jour fait à la série : le dire évite d'avoir à le deviner. */
const EFFECT: Partial<Record<DayState, string>> = {
  frozen: 'Un gel a sauvé la série.',
  paused: 'Ne compte pas, ne casse pas la série.',
  rest: 'Aucun effet sur la série.',
};

export interface DayStatus {
  state: DayState;
  /** Série actuelle, relue après chaque choix. */
  streak: number;
  onChoose: (choice: DayChoice) => Promise<void>;
}

/**
 * Le choix d'un jour. « Fait / pas fait » se décide ici ; les autres suivis se
 * saisissent dans la feuille, il ne leur reste qu'à pouvoir passer le jour.
 */
export function DayChoicePicker({ habit, day, canSkip = true }: { habit: Habit; day: DayStatus; canSkip?: boolean }) {
  const { state, streak, onChoose } = day;
  const boolean = trackingOf(habit).type === 'BOOLEAN';
  const effect =
    state === 'missed'
      ? streak > 0
        ? 'La série a repris depuis.'
        : 'La série repart au prochain jour fait.'
      : EFFECT[state];
  // Rien à passer un jour où rien n'est prévu, ni un jour chiffré déjà réussi.
  if (!boolean && (!canSkip || state === 'done' || state === 'rest')) return null;

  const options: [DayChoice, string, boolean][] = boolean
    ? state === 'rest'
      ? [
          ['done', 'Fait', false],
          ['open', 'Rien de prévu', true],
        ]
      : [
          ['done', 'Fait', state === 'done'],
          ['skipped', 'Passer ce jour', state === 'paused'],
          ['open', 'Pas fait', state !== 'done' && state !== 'paused'],
        ]
    : [[state === 'paused' ? 'open' : 'skipped', 'Passer ce jour', state === 'paused']];

  const shown = canSkip ? options : options.filter(([choice]) => choice !== 'skipped');

  return (
    <div className="mb-5">
      <p aria-live="polite" className="text-base text-muted">
        {/* « À faire » n'apprend rien : la feuille s'ouvre justement pour le faire. */}
        {state !== 'todo' && (
          <>
            <span className="font-semibold text-ink">{DAY_STATE_LABELS[state]}.</span> {effect}{' '}
          </>
        )}
        {streak > 0 && `Série : ${streak} ${streakUnit(habit, streak)}.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {shown.map(([choice, label, selected]) => (
          <button
            key={label}
            type="button"
            onClick={() => void onChoose(choice)}
            aria-pressed={selected}
            className={`${secondaryButton} flex-auto whitespace-nowrap !px-3 ${selected ? '!border-action-primary !bg-action-primary !text-on-action-primary' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
