import type { Habit, HabitLog } from '../../db/types.ts';
import { describeFrequency } from '../../lib/frequency.ts';
import { streakUnit } from '../../lib/streaks.ts';
import { formatProgress, progressPct, timerState, trackingOf } from '../../lib/tracking.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { HabitTile, IconButton } from '../ui/kit.tsx';
import { onActivateKey } from '../ui/a11y.ts';

/**
 * L'action de la ligne. L'icône annonce ce que fait le tap : une case à cocher
 * se coche, un « + » ouvre la saisie, une flèche le chrono, une liste les étapes.
 */
export function ActionButton({ habit, done, onClick }: { habit: Habit; done: boolean; onClick: () => void }) {
  const tracking = trackingOf(habit);
  const [icon, verb]: [IconName | null, string] =
    tracking.type === 'BOOLEAN'
      ? [null, 'Valider']
      : tracking.type === 'CHECKLIST'
        ? ['list', 'Cocher les étapes']
        : tracking.inputMode === 'timer'
          ? ['play', 'Chronométrer']
          : ['plus', 'Ajouter une valeur'];
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      // `aria-pressed` n'a de sens que pour la vraie bascule.
      aria-pressed={tracking.type === 'BOOLEAN' ? done : undefined}
      aria-label={`${tracking.type !== 'BOOLEAN' && done ? 'Modifier la saisie' : verb} : ${habit.name}`}
      className="-mr-1 flex h-12 w-12 shrink-0 items-center justify-center"
    >
      <span
        className={`flex h-10 w-10 items-center justify-center rounded-chip ${
          done ? 'bg-on-color [animation:pop_.28s_ease]' : 'border-2 border-control bg-surface text-ink'
        }`}
        style={done ? { color: habit.color } : undefined}
      >
        {done ? (
          <Icon name="check" size={22} stroke={3} />
        ) : (
          icon && <Icon name={icon} size={20} stroke={2.2} />
        )}
      </span>
    </button>
  );
}

/**
 * Une habitude, une ligne — qui se peint à mesure qu'elle avance : lavis léger
 * tant qu'elle est en cours, aplat plein quand elle est faite.
 */
export function PaintedRow({
  habit,
  done,
  streak,
  weekLabel,
  log,
  onToggle,
  onOpen,
  onOpenNote,
}: {
  habit: Habit;
  done: boolean;
  streak: number;
  /** « 2 / 3 cette semaine » (cf. `describeWeek`) ; `null` si elle a des jours prévus. */
  weekLabel: string | null;
  /** Check-in du jour affiché. */
  log: HabitLog | undefined;
  onToggle: () => void;
  onOpen: () => void;
  onOpenNote: () => void;
}) {
  const tracking = trackingOf(habit);
  const pct = done ? 100 : tracking.type === 'BOOLEAN' ? 0 : progressPct(tracking, log?.value);
  const details = [
    timerState(habit) === 'running' && 'Chrono en cours',
    tracking.type !== 'BOOLEAN' && !done && formatProgress(habit, log?.value ?? 0),
    weekLabel,
    streak > 0 && `${streak} ${streakUnit(habit, streak)} d’affilée`,
  ].filter(Boolean);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={onActivateKey(onOpen)}
      className="relative isolate flex h-full min-h-[72px] cursor-pointer items-center gap-3 overflow-hidden rounded-card bg-surface px-3.5 py-2.5"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 -z-10 transition-[width,background-color] duration-[350ms] ease-out"
        style={{
          width: `${pct}%`,
          background: done ? habit.color : `color-mix(in srgb, ${habit.color} 32%, var(--color-surface))`,
        }}
      />
      <HabitTile habit={habit} />
      <div className={`min-w-0 flex-1 ${done ? 'text-on-color' : 'text-ink'}`}>
        <div className="line-clamp-2 text-base font-bold leading-snug">{habit.name}</div>
        <div className="flex flex-wrap gap-x-3 text-sm leading-snug">
          {details.length > 0 ? (
            details.map((d) => <span key={String(d)}>{d}</span>)
          ) : (
            <span>{describeFrequency(habit.frequency)}</span>
          )}
        </div>
      </div>
      {/* Une case à cocher n'ouvre pas la saisie : la note a son propre accès. */}
      {tracking.type === 'BOOLEAN' && done && (
        <span className="-mr-3" onClick={(e) => e.stopPropagation()}>
          <IconButton
            icon="pen"
            label={`Ajouter une note : ${habit.name}`}
            onClick={onOpenNote}
            className="text-on-color"
          />
        </span>
      )}
      <ActionButton habit={habit} done={done} onClick={onToggle} />
    </div>
  );
}
