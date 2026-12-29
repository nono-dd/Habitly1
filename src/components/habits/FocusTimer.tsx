import { useEffect, useId, useRef, useState } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';
import { announcePhase, finishTimer } from '../../hooks/useTimerAutoStop.ts';
import { useElapsed } from '../../hooks/useElapsed.ts';
import { useWakeLock } from '../../hooks/useWakeLock.ts';
import { dayKey } from '../../lib/frequency.ts';
import { sessionStartDay } from '../../lib/session.ts';
import { dayLine, effortMs, isTimer, phaseAt, timerLimitMs, unitMs } from '../../lib/timer.ts';
import { formatElapsed, timerElapsedMs, timerState } from '../../lib/tracking.ts';
import { Icon } from '../ui/Icon.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import { FieldError, HabitTile, IconButton, dangerButton, linkButton, primaryButton, secondaryButton } from '../ui/kit.tsx';

export interface TimerActions {
  pause: () => void;
  resume: () => void;
  stop: () => void;
  cancel: () => void;
}

interface FocusTimerProps extends TimerActions {
  habit: Habit;
  /** Déjà enregistré ce jour-là, dans l'unité de l'habitude. */
  recorded: number;
  elapsed: number;
  paused: boolean;
  finished: boolean;
  busy?: boolean;
  error?: string | undefined;
  /** Quitter le plein écran sans toucher à la session. */
  onReduce: () => void;
}

/** La séance au premier plan : le temps au centre, l'app floutée derrière. */
export function FocusTimer({ habit, recorded, elapsed, paused, finished, busy = false, error, onReduce, pause, resume, stop, cancel }: FocusTimerProps) {
  const title = useId();
  const [confirming, setConfirming] = useState(false);
  useWakeLock(!paused && !finished);
  const t = habit.tracking;
  if (!isTimer(t)) return null;

  const limit = timerLimitMs(t, recorded);
  const shown = Math.min(elapsed, limit);
  const phase = finished ? null : phaseAt(t, recorded, shown);
  const target = t.target * unitMs(t.unit);
  const before = recorded >= t.target ? 0 : (recorded * unitMs(t.unit)) / target;
  const now = finished ? 1 : Math.min(1, before + effortMs(t.intervals, shown) / target);
  const label = finished ? 'Séance terminée' : paused ? 'En pause' : phase ? (phase.kind === 'rest' ? 'Repos' : 'Effort') : 'Session en cours';

  return (
    <Sheet labelledBy={title} look="focus" onClose={onReduce}>
      <div className="flex items-center gap-3">
        <HabitTile habit={habit} />
        <h2 id={title} className="min-w-0 flex-1 break-words text-lg font-bold leading-tight text-ink">{habit.name}</h2>
        <IconButton icon="x" label={finished ? 'Fermer' : 'Réduire le minuteur'} onClick={onReduce} className="-mr-2 text-ink hover:bg-pressed" />
      </div>

      <div className="relative mx-auto my-6 aspect-square w-full max-w-[272px]">
        <Ring before={before} now={now} />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center">
          {/* Lu à chaque changement de phase, pas à chaque seconde. */}
          <span role="status" className={`text-base font-bold ${phase?.kind === 'rest' && !paused ? 'text-action-link' : 'text-ink'}`}>
            {label}
          </span>
          {finished ? (
            <Icon name="check" size={64} stroke={2.6} />
          ) : (
            <Digits ms={phase ? Math.ceil(phase.leftMs / 1000) * 1000 : shown} />
          )}
          {!finished && (
            <span className="text-sm text-muted">{phase ? `Série ${phase.round} sur ${phase.rounds}` : `sur ${formatElapsed(limit)}`}</span>
          )}
        </div>
      </div>

      <p className="text-center text-base text-ink">{finished ? 'Objectif atteint. Ton temps est enregistré.' : dayLine(t, recorded)}</p>
      {phase && <p className="mt-0.5 text-center text-sm text-muted">Le repos ne compte pas dans le total.</p>}
      {error && <div className="mt-4"><FieldError>{error}</FieldError></div>}

      {finished ? (
        <button type="button" className={`${primaryButton} mt-5 w-full`} onClick={onReduce}>Fermer</button>
      ) : confirming ? (
        <CancelSession onConfirm={cancel} onKeep={() => setConfirming(false)} />
      ) : (
        <>
          <div className="mt-5 flex gap-3">
            <button type="button" className={`${secondaryButton} flex-1`} disabled={busy} onClick={paused ? resume : pause}>
              {paused ? 'Reprendre' : 'Pause'}
            </button>
            <button type="button" className={`${primaryButton} flex-1`} disabled={busy} onClick={stop}>Arrêter</button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
            <span className="text-sm text-muted">Arrêter ajoute la session au total.</span>
            <button type="button" className={linkButton} onClick={() => setConfirming(true)}>Annuler la session</button>
          </div>
        </>
      )}
    </Sheet>
  );
}

/** Le même plein écran, branché sur une habitude de la liste. Se ferme avec la session,
 *  sauf quand elle arrive d'elle-même à l'objectif : il le dit d'abord. */
export function FocusSession({ habit, log, busy, error, actions, autoStop, onClose }: {
  habit: Habit;
  /** Enregistrement d'aujourd'hui. */
  log: HabitLog | undefined;
  busy: boolean;
  error?: string | undefined;
  actions: TimerActions;
  /** Arrêt à l'objectif, là où `useTimerAutoStop` ne voit rien (espace privé). */
  autoStop?: () => Promise<void>;
  onClose: () => void;
}) {
  const elapsed = useElapsed(habit);
  const state = timerState(habit);
  const recorded = recordedToday(habit, log);
  const limit = isTimer(habit.tracking) ? timerLimitMs(habit.tracking, recorded) : Infinity;
  const reached = state === 'running' && elapsed >= limit;
  /** Dernière image de la session : à l'arrêt, le total du jour vient de changer. */
  const last = useRef<{ habit: Habit; recorded: number; limit: number; finished?: boolean } | null>(null);
  if (state !== 'idle') last.current = { habit, recorded, limit };
  const seen = last.current;
  const over = state === 'idle' && seen !== null;
  // Jugé une fois, sur l'heure de l'arrêt : il peut survenir entre deux secondes affichées.
  if (over) seen.finished ??= timerElapsedMs(seen.habit, new Date()) >= seen.limit;
  const finished = over && seen.finished === true;

  const closing = useRef(onClose);
  closing.current = onClose;
  useEffect(() => {
    if (over && !finished) closing.current();
  }, [over, finished]);

  const stopping = useRef(false);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (!reached || !autoStop || stopping.current) return;
    stopping.current = true;
    void finishTimer(habit.id, autoStop).catch(() => setRefused(true));
  }, [reached, autoStop, habit.id]);

  const phase = phaseAt(habit.tracking, recorded, elapsed);
  useEffect(() => {
    if (state === 'running' && phase) announcePhase(habit.id, phase);
  });

  if (!seen || (over && !finished)) return null;
  return (
    <FocusTimer
      habit={habit}
      recorded={finished ? seen.recorded : recorded}
      elapsed={elapsed}
      paused={state === 'paused'}
      finished={finished}
      busy={busy || (reached && !!autoStop && !refused)}
      error={error ?? (refused ? 'Temps non enregistré. Appuie sur Arrêter pour réessayer.' : undefined)}
      onReduce={onClose}
      {...actions}
    />
  );
}

/** Ce que la session complète : le total du jour où elle a commencé. */
export const recordedToday = (habit: Habit, log: HabitLog | undefined): number =>
  log && log.date === (sessionStartDay(habit) ?? dayKey(new Date())) ? (log.value ?? 0) : 0;

/** Vert : déjà enregistré. Bleu : la session, qui ne l'est pas encore. */
function Ring({ before, now }: { before: number; now: number }) {
  const arc = (share: number) => ({ pathLength: 1, strokeDasharray: `${share} 1`, strokeLinecap: 'butt' as const });
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full -rotate-90" fill="none" strokeWidth={7}>
      <circle cx={50} cy={50} r={46} stroke="var(--color-surface-2)" />
      <circle cx={50} cy={50} r={46} stroke={now >= 1 ? 'var(--color-progress)' : 'var(--color-brand-blue)'} {...arc(now)} />
      {before > 0 && <circle cx={50} cy={50} r={46} stroke="var(--color-progress)" {...arc(before)} />}
    </svg>
  );
}

/** Le temps mesuré sera perdu : on le demande sur place. */
export function CancelSession({ onConfirm, onKeep }: { onConfirm: () => void; onKeep: () => void }) {
  return (
    <div role="group" aria-label="Annuler cette session ?" className="mt-4">
      <p className="text-base leading-normal text-ink">
        Annuler cette session ? Son temps ne sera pas enregistré. Ton total ne change pas.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={dangerButton} onClick={onConfirm}>
          Annuler la session
        </button>
        <button type="button" autoFocus className={secondaryButton} onClick={onKeep}>
          Continuer
        </button>
      </div>
    </div>
  );
}

/** Temps affiché chiffre par chiffre, dans des cases de même largeur : le compteur ne
 *  tremble pas à chaque seconde. */
export function Digits({ ms }: { ms: number }) {
  const text = formatElapsed(ms);
  return (
    <div
      role="timer"
      aria-label={text}
      className={`flex justify-center titre leading-none text-ink ${text.length > 5 ? 'text-4xl' : 'text-5xl'}`}
    >
      {[...text].map((c, i) => (
        <span key={i} aria-hidden="true" className={`text-center ${c === ':' ? 'w-[0.35em]' : 'w-[0.78em]'}`}>
          {c}
        </span>
      ))}
    </div>
  );
}
