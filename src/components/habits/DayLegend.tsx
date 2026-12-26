import type { Habit } from '../../db/types.ts';
import { markedCellStyle } from '../../lib/color.ts';
import type { DayState } from '../../lib/dayState.ts';

const ENTRIES: [DayState, string][] = [
  ['done', 'Fait'],
  ['missed', 'Manqué'],
  ['rest', 'Rien de prévu'],
  ['frozen', 'Gelé : série sauvée'],
  ['paused', 'Passé ou en pause'],
];

/** Explique les cases réellement affichées, et seulement elles. `habit` ne prête
 *  que sa couleur. */
export function DayLegend({ habit, states }: { habit: Habit; states: ReadonlySet<DayState> }) {
  const shown = ENTRIES.filter(([state]) => states.has(state));
  if (shown.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
      {shown.map(([state, label]) => (
        <li key={state} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 rounded-mark"
            style={markedCellStyle(habit, { state, level: 4 })}
          />
          {label}
        </li>
      ))}
    </ul>
  );
}
