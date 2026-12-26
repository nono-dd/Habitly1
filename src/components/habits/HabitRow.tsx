import { useState } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';
import { describeFrequency } from '../../lib/frequency.ts';
import { streakUnit } from '../../lib/streaks.ts';
import { formatProgress, progressPct, timerState, trackingOf } from '../../lib/tracking.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { HabitTile, IconButton, press } from '../ui/kit.tsx';
import { onActivateKey } from '../ui/a11y.ts';

/**
 * L'action de la ligne. L'icône annonce ce que fait le tap : une case à cocher
 * se coche, un « + » ouvre la saisie, une flèche le chrono, une liste les étapes.
 */
export function ActionButton({ habit, done, onClick }: { habit: Habit; done: boolean; onClick: () => void }) {
  const tracking = trackingOf(habit);
  // La coche ne s'anime que si elle vient d'être posée : à l'ouverture de la liste,
  // rien ne vient de se passer.
  const [last, setLast] = useState({ done, justDone: false });
  if (last.done !== done) setLast({ done, justDone: done });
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
      className="group/action -mr-1 flex h-12 w-12 shrink-0 items-center justify-center"
    >
      <span
        // Sans quoi la coche rebondirait encore à chaque retour sur l'accueil.
        onAnimationEnd={() => setLast({ done, justDone: false })}
        className={`flex h-10 w-10 items-center justify-center rounded-chip transition-[scale] duration-150 group-active/action:scale-[0.94] ${
          done ? `bg-on-color ${last.justDone ? 'animate-pop' : ''}` : 'border-2 border-control bg-surface text-ink'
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

/** Une habitude en pause, telle que sa ligne la montre. */
export interface RowPause {
  label: string;
  /** Absent un jour passé : on n'y reprend rien, on coche ou non. */
  onResume?: () => void;
}

/** Remplace la case à cocher d'une habitude en pause. */
export function ResumeButton({ habit, onClick }: { habit: Habit; onClick: () => void }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={`Reprendre : ${habit.name}`}
      className={`min-h-11 shrink-0 rounded-chip bg-surface-2 px-3.5 text-sm font-semibold text-ink ${press}`}
    >
      Reprendre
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
  pause,
  onToggle,
  onOpen,
  onOpenNote,
  keepNote = false,
}: {
  habit: Habit;
  done: boolean;
  streak: number;
  /** « 2 / 3 cette semaine » (cf. `describePeriod`) ; `null` si elle a des jours prévus. */
  weekLabel: string | null;
  /** Check-in du jour affiché. */
  log: HabitLog | undefined;
  /** Habitude en pause ce jour-là, et pas faite pour autant. */
  pause?: RowPause | undefined;
  onToggle: () => void;
  onOpen: () => void;
  onOpenNote: () => void;
  /** Garde l'accès à la note même à vide, là où aucune fiche ne le donne. */
  keepNote?: boolean;
}) {
  const tracking = trackingOf(habit);
  const pct = done ? 100 : tracking.type === 'BOOLEAN' ? 0 : progressPct(tracking, log?.value);
  const details = pause ? [pause.label] : [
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
        className="absolute inset-y-0 left-0 -z-10 transition-[width,background-color] duration-300"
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
      {tracking.type === 'BOOLEAN' && (done || log?.note || keepNote) && (
        <span className="-mr-3" onClick={(e) => e.stopPropagation()}>
          <IconButton
            icon="pen"
            label={`${log?.note ? 'Relire la note' : 'Ajouter une note'} : ${habit.name}`}
            onClick={onOpenNote}
            className={done ? 'text-on-color' : 'text-muted hover:text-ink'}
          />
        </span>
      )}
      {pause?.onResume ? (
        <ResumeButton habit={habit} onClick={pause.onResume} />
      ) : (
        <ActionButton habit={habit} done={done} onClick={onToggle} />
      )}
    </div>
  );
}
