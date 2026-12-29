import { useState } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';
import type { quotaFor } from '../../lib/regularity.ts';
import { formatNumber, plural, progressPct, quickAmounts, formatElapsed, timerState, unitFor } from '../../lib/tracking.ts';
import { useElapsed } from '../../hooks/useElapsed.ts';
import { effortMs, isTimer, phaseAt, timerLimitMs, unitMs, type Phase } from '../../lib/timer.ts';
import { CancelSession, recordedToday, type TimerActions } from '../habits/FocusTimer.tsx';
import { Icon } from '../ui/Icon.tsx';
import { FieldError, HabitTile, linkButton, primaryButton, secondaryButton } from '../ui/kit.tsx';

export interface HabitRow {
  h: Habit;
  log: HabitLog | undefined;
  done: boolean;
  q: ReturnType<typeof quotaFor> | null;
}

/** « 12/20 pages » : le total du jour face à la cible. */
export function dayTotal({ h: { tracking: t }, log }: HabitRow): string {
  const v = log?.value ?? 0;
  if (t.type === 'BOOLEAN') return '';
  const target = t.type === 'QUANTITY' ? t.target : t.items.length;
  const unit = t.type === 'QUANTITY' ? unitFor(target, t.unit) : target >= 2 ? 'étapes' : 'étape';
  return `${formatNumber(v)}/${formatNumber(target)} ${unit}`;
}

function dayFacts(row: HabitRow): string {
  const { h, log, done } = row;
  const t = h.tracking;
  if (t.type === 'BOOLEAN') return done ? 'Réalisée' : 'À faire';
  const v = log?.value ?? 0;
  const left = (t.type === 'QUANTITY' ? t.target : t.items.length) - v;
  const state = done ? 'Réalisée' : v > 0 && left > 0 ? `Encore ${formatNumber(Number(left.toFixed(6)))}` : 'À faire';
  return `${dayTotal(row)} · ${state}`;
}

/** Ce que l'action rapide ajoute à une quantité. */
export const quickStep = ({ tracking: t }: Habit): number =>
  t.type === 'QUANTITY' && t.inputMode !== 'timer' ? (quickAmounts(t.target, t.unit)[1] ?? 1) : 0;

export interface HabitFailure {
  text: string;
  /** Sans action, il n'y a rien à retenter d'ici. */
  retry?: { label: string; run: () => void };
  onClose?: () => void;
  /** Une question plutôt qu'une erreur. */
  question?: boolean;
}

interface HabitCardProps {
  row: HabitRow;
  busy: boolean;
  /** Terminée à l'instant : elle reste à sa place le temps de le voir. */
  fresh: boolean;
  failure: HabitFailure | undefined;
  onOpen: () => void;
  onAct: () => void;
  session: TimerActions;
  /** Remet la séance au premier plan. */
  onFocus: () => void;
}

export function HabitCard({ row, busy, fresh, failure, onOpen, onAct, session, onFocus }: HabitCardProps) {
  const { h, log, done, q } = row;
  const t = h.tracking;
  const v = log?.value ?? 0;
  const timer = isTimer(t);
  const state = timer ? timerState(h) : 'idle';
  const open = state !== 'idle';
  const plus = quickStep(h);
  const recorded = recordedToday(h, log);
  const elapsed = Math.min(useElapsed(h), timer ? timerLimitMs(t, recorded) : Infinity);
  const dayPct = done ? 100 : progressPct(t, v);
  const pct = q ? (q.adjustedQuota ? Math.min(100, (100 * q.eligibleCompleted) / q.adjustedQuota) : 0) : dayPct;
  const ahead = open && !q && timer ? Math.min(100, dayPct + (effortMs(t.intervals, elapsed) / (t.target * unitMs(t.unit))) * 100) : 0;
  const action = plus ? `Ajouter ${formatNumber(plus)}` : t.type === 'BOOLEAN' ? (done ? 'Décocher' : 'Cocher') : timer ? 'Démarrer' : 'Saisir';
  const week = q?.civilDays === 7;
  const extra = q?.adjustedQuota ? q.eligibleCompleted - q.adjustedQuota : 0;
  const icon = t.type === 'BOOLEAN' ? 'check' : timer ? 'play' : 'list';

  const button = (
    <button className={`rd ${done && (t.type === 'BOOLEAN' || fresh) ? 'on' : ''}`} disabled={busy} aria-label={`${action} · ${h.name}`} onClick={onAct}>
      {fresh && done ? <Icon name="check" size={24} stroke={2.4} /> : plus ? `+${formatNumber(plus)}` : <Icon name={icon} size={22} stroke={2.2} />}
    </button>
  );
  return (
    <li className={`hab ${fresh && done ? 'vient' : ''}`} data-habit={h.id}>
      <div className="ht">
        {ahead > 0 && <span className="plein bleu" style={{ width: `${ahead}%` }} />}
        <span className="plein vert" style={{ width: `${pct}%` }} />
        <HabitTile habit={h} />
        <button className="ouv" onClick={onOpen}>
          <span className="nom">{h.name}</span>
          {q ? (
            <>
              <span className="val">
                {q.adjustedQuota
                  ? `${q.eligibleCompleted}/${plural(q.adjustedQuota, 'jour')} ${week ? 'cette semaine' : 'ce mois-ci'}`
                  : 'Période non évaluée'}
              </span>
              {!!q.adjustedQuota && (
                <span className="sous">
                  {extra < 0 ? (
                    `Encore ${plural(-extra, 'jour')}, quand tu veux`
                  ) : (
                    <>
                      {extra > 0 ? `Quota atteint, ${plural(extra, 'jour')} de plus` : 'Quota atteint'}
                      <Icon name="check" size={16} stroke={2.6} />
                    </>
                  )}
                </span>
              )}
              {t.type !== 'BOOLEAN' && <span className="val">{dayFacts(row)}</span>}
            </>
          ) : (
            <span className="val">
              {open ? `${dayTotal(row)} · Session ${state === 'paused' ? 'en pause' : 'en cours'}` : dayFacts(row)}
            </span>
          )}
        </button>
        {open ? (
          <Icon name="chevronRight" size={24} className="mr-3 shrink-0" />
        ) : q ? (
          <span className="auj">
            {button}
            <span aria-hidden="true">Aujourd’hui</span>
          </span>
        ) : (
          button
        )}
      </div>
      {open && (
        <Session
          recorded={`${formatNumber(v)} ${t.type === 'QUANTITY' ? unitFor(v, t.unit) : ''}`}
          elapsed={elapsed}
          paused={state === 'paused'}
          busy={busy}
          phase={phaseAt(t, recorded, elapsed)}
          onFocus={onFocus}
          {...session}
        />
      )}
      {failure && (
        <div className="bas" role={failure.question ? 'group' : undefined}>
          {failure.question ? <p className="text-base leading-normal">{failure.text}</p> : <FieldError>{failure.text}</FieldError>}
          <div className="mt-3 flex flex-wrap gap-2">
            {failure.retry && <button className={primaryButton} disabled={busy} onClick={failure.retry.run}>{failure.retry.label}</button>}
            {failure.onClose && <button className={secondaryButton} onClick={failure.onClose}>Laisser</button>}
          </div>
        </div>
      )}
    </li>
  );
}

function Session({
  recorded,
  elapsed,
  paused,
  busy,
  pause,
  resume,
  stop,
  cancel,
  phase,
  onFocus,
}: { recorded: string; elapsed: number; paused: boolean; busy: boolean; phase: Phase | null; onFocus: () => void } & TimerActions) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="bas">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <div className="cle">Enregistré</div>
          <div className="temps">{recorded}</div>
        </div>
        <div className="mr-auto">
          <div className="cle s">{paused ? 'Session en pause' : 'Session en cours'}</div>
          <div className="temps" role="timer">{formatElapsed(elapsed)}</div>
        </div>
        {!confirming && (
          <div className="flex flex-1 gap-2 sm:flex-none">
            <button className={`${secondaryButton} flex-1`} disabled={busy} onClick={paused ? resume : pause}>
              {paused ? 'Reprendre' : 'Pause'}
            </button>
            <button className={`${primaryButton} flex-1`} disabled={busy} onClick={stop}>
              Arrêter
            </button>
          </div>
        )}
      </div>
      {confirming ? (
        <CancelSession onConfirm={cancel} onKeep={() => setConfirming(false)} />
      ) : (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
          <span className="w-full text-sm text-muted">
            {phase
              ? `${phase.kind === 'rest' ? 'Repos' : 'Effort'}, série ${phase.round} sur ${phase.rounds}. Encore ${formatElapsed(phase.leftMs)}.`
              : 'Arrêter ajoute la session au total.'}
          </span>
          <button className={linkButton} onClick={onFocus}>Plein écran</button>
          <button className={linkButton} onClick={() => setConfirming(true)}>
            Annuler la session
          </button>
        </div>
      )}
    </div>
  );
}

/** Une habitude réalisée, en petit sous les autres. */
export function DoneHabit({ row, busy, onOpen, onUncheck }: { row: HabitRow; busy: boolean; onOpen: () => void; onUncheck: () => void }) {
  const { h } = row;
  const total = dayTotal(row);
  const check = <Icon name="check" size={20} stroke={2.6} />;
  return (
    <li className="hf" data-habit={h.id}>
      <button className="ouvre" onClick={onOpen}>
        <HabitTile habit={h} size={32} />
        <span className="hn">{h.name}</span>
        {total && <span className="hv">{total}</span>}
      </button>
      {h.tracking.type === 'BOOLEAN' ? (
        <button className="fin" disabled={busy} aria-label={`Décocher · ${h.name}`} onClick={onUncheck}>
          {check}
        </button>
      ) : (
        <span className="fin">{check}</span>
      )}
    </li>
  );
}
