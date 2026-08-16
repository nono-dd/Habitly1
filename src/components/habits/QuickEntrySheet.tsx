import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import { formatProgress, trackingOf, timerTargetMs } from '../../lib/tracking.ts';
import { parseQuantity, MAX_QUANTITY_VALUE } from '../../lib/validation.ts';
import { armTimerSound, playTimerDone } from '../../lib/sound.ts';
import { dayKey } from '../../lib/frequency.ts';
import { tryBeginTimerStop, endTimerStop } from '../../hooks/useTimerAutoStop.ts';
import { useToday } from '../../hooks/useToday.ts';
import { Icon } from '../ui/Icon.tsx';

/**
 * Actions fermées sur l'identité de l'habitude/la date par l'appelant (même
 * philosophie de découplage que `HabitForm.onSubmit`) — ce composant ne connaît
 * jamais directement la couche persistance, ce qui permet de le réutiliser tel
 * quel pour les habitudes privées (chiffrées) comme pour les publiques.
 */
export interface QuickEntrySheetActions {
  addQuantityValue: (amount: number, note?: string) => Promise<void>;
  setNote: (note: string) => Promise<void>;
  startTimer: () => Promise<void>;
  /** Met en pause (le temps couru est mis en banque, cf. `Habit.timerAccumulatedMs`). */
  pauseTimer: () => Promise<void>;
  /** Repart d'une pause sans perdre le temps déjà acquis. */
  resumeTimer: () => Promise<void>;
  stopTimer: (note?: string) => Promise<void>;
  cancelTimer: () => Promise<void>;
  /** Coche / décoche une étape (habitudes CHECKLIST). */
  toggleChecklistItem: (itemId: string) => Promise<void>;
}

interface QuickEntrySheetProps {
  habit: Habit;
  /** Log du jour ciblé, s'il existe déjà (valeur/note en cours). */
  todayLog: HabitLog | undefined;
  /** Jour visé par la saisie (défaut : aujourd'hui). Les actions restent
   *  fermées sur la date par l'appelant — cette prop ne sert qu'à l'affichage
   *  et à désactiver le chronomètre (on ne chronomètre pas le passé). */
  forDate?: Date;
  actions: QuickEntrySheetActions;
  onClose: () => void;
}

/**
 * Bottom sheet léger pour la saisie quantitative, le chronomètre et les notes.
 * Pas de composant Modal générique dans le projet (retiré lors du passage aux
 * écrans plein page) — celui-ci reste volontairement local à ce besoin précis.
 */
export function QuickEntrySheet({ habit, todayLog, forDate, actions, onClose }: QuickEntrySheetProps) {
  const tracking = trackingOf(habit);
  // Comparé au jour de `useToday`, jamais à l'horloge système directement (cf.
  // `useToday`) : sinon l'app ouverte à cheval sur minuit peut désaccorder ce
  // panneau (chrono affiché/masqué, libellé de jour) du reste de l'écran qui
  // l'a ouvert avec la même `forDate`.
  const today = useToday();
  const isToday = forDate === undefined || dayKey(forDate) === dayKey(today);
  const dayLabel = isToday ? 'aujourd’hui' : format(forDate!, 'EEEE d MMMM', { locale: fr });
  const [amount, setAmount] = useState('');
  const [note, setNoteText] = useState(todayLog?.note ?? '');
  const [now, setNow] = useState(() => Date.now());
  // `habit` est un instantané passé en prop (pas une souscription live) : après un
  // démarrage/arrêt déclenché PAR ce panneau, le prop ne se rafraîchit pas tout
  // seul. On garde donc un état local optimiste plutôt que de dépendre du prop
  // pour refléter le chronomètre en cours pendant que ce panneau reste ouvert.
  // Les DEUX champs d'état sont suivis : sans la banque, une pause remettrait
  // l'affichage à zéro alors que le temps est bien acquis en base.
  const [localStartedAt, setLocalStartedAt] = useState(habit.activeTimerStartedAt);
  /** `undefined` = pas de banque du tout (chrono au repos). Sa PRÉSENCE — même à
   *  0 — signale la pause, exactement comme en base (cf. `timerState`). */
  const [localBankedMs, setLocalBankedMs] = useState(habit.timerAccumulatedMs);
  const [finished, setFinished] = useState(false);

  const running = localStartedAt !== null && !finished;
  const paused = localStartedAt === null && localBankedMs !== undefined && !finished;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  // Même calcul que la base (cf. `timerElapsedMs`), sur l'état local : en pause,
  // seul le temps en banque compte ; en marche, on y ajoute le segment courant.
  const elapsedMs = running
    ? (localBankedMs ?? 0) + Math.max(0, now - new Date(localStartedAt!).getTime())
    : (localBankedMs ?? 0);
  const targetMs =
    tracking.type === 'QUANTITY' && tracking.inputMode === 'timer' ? timerTargetMs(tracking) : 0;
  const reached = running && targetMs > 0 && elapsedMs >= targetMs;

  // Objectif atteint pendant que le panneau est ouvert : arrêt auto + son, avec
  // le même verrou que le hook global (useTimerAutoStop) pour ne jamais cumuler
  // deux fois les minutes. Le panneau se referme après un court « bravo ».
  // Garde par ref SANS cleanup du setTimeout : `setFinished` fait retomber
  // `reached` au re-render suivant, un cleanup annulerait donc la fermeture.
  const finishHandled = useRef(false);
  useEffect(() => {
    if (!reached || finishHandled.current) return;
    finishHandled.current = true;
    setFinished(true);
    if (tryBeginTimerStop(habit.id)) {
      void actions
        .stopTimer(note.trim() || undefined)
        .then(() => playTimerDone())
        .finally(() => endTimerStop(habit.id));
    }
    window.setTimeout(onClose, 1600); // onClose est idempotent si déjà fermé à la main
    // eslint-disable-next-line react-hooks/exhaustive-deps -- déclenché une seule fois, à l'atteinte
  }, [reached]);
  // Bornée par lib/validation : nombre fini, > 0 et ≤ MAX_QUANTITY_VALUE.
  const amountNum = parseQuantity(amount);
  const amountValid = amountNum !== null;
  const currentValue = todayLog?.value ?? 0;
  /* `todayLog` est recalculé à chaque rendu depuis la requête live des logs
     (contrairement à `habit`, instantané figé — cf. plus haut) : cocher une
     étape se reflète donc ici sans état local optimiste. */
  const checkedItems = todayLog?.checkedItems ?? [];

  async function handleAddManual() {
    if (amountNum === null) return;
    await actions.addQuantityValue(amountNum, note.trim() || undefined);
    onClose();
  }

  /** Démarrer (à zéro) ou reprendre après une pause — la banque n'est vidée que
   *  par un vrai démarrage, `startTimer` s'en charge côté base. */
  async function handleStartOrResume() {
    armTimerSound(); // geste utilisateur : débloque l'audio pour la sonnerie de fin
    const startedAt = new Date().toISOString();
    setNow(new Date(startedAt).getTime()); // évite un affichage négatif avant le 1er tick
    setLocalStartedAt(startedAt);
    if (paused) await actions.resumeTimer();
    else {
      setLocalBankedMs(undefined); // vrai départ : aucune banque
      await actions.startTimer();
    }
  }

  async function handlePause() {
    // La banque locale est figée AVANT de couper le segment, sinon l'affichage
    // retomberait à zéro le temps que l'écriture revienne.
    setLocalBankedMs(elapsedMs);
    setLocalStartedAt(null);
    await actions.pauseTimer();
  }

  async function handleStop() {
    await actions.stopTimer(note.trim() || undefined);
    onClose();
  }

  async function handleCancelTimer() {
    await actions.cancelTimer();
    onClose();
  }

  async function handleSaveNoteOnly() {
    await actions.setNote(note.trim());
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-8"
      onClick={onClose}
    >
      {/* Feuille remontante tant que l'app remplit l'écran ; dès que le cadre flotte
          (≥ sm), une feuille collée au bas du viewport en serait détachée → dialogue centré. */}
      {/* `dialog` + `aria-modal` : même exposition que ConfirmDialog. Sans rôle,
          un lecteur d'écran annonce une pile de champs sans dire qu'une feuille
          s'est ouverte par-dessus l'écran ni sur quelle habitude elle porte. */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="saisie-titre"
        className="w-full max-w-[420px] rounded-t-[24px] border-t border-line bg-frame p-5 pb-8 sm:max-w-[460px] sm:rounded-[24px] sm:border sm:pb-6 sm:shadow-[0_30px_80px_rgba(0,0,0,.6)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line sm:hidden" />

        <div className="mb-4 flex items-center gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ background: `${habit.color}22`, color: habit.color }}
          >
            <Icon name={habit.icon} size={20} />
          </span>
          <div className="min-w-0">
            <div id="saisie-titre" className="text-base font-medium text-ink">
              {habit.name}
            </div>
            {tracking.type === 'QUANTITY' || tracking.type === 'CHECKLIST' ? (
              <div className="text-xs text-faint">
                {formatProgress(habit, currentValue)} {dayLabel}
              </div>
            ) : (
              !isToday && <div className="text-xs text-faint">{dayLabel}</div>
            )}
          </div>
        </div>

        {/* Checklist : les étapes se cochent une à une, le jour se valide tout
            seul quand la dernière tombe (cf. `isDayComplete`). Pas de bouton
            « Enregistrer » — chaque bascule est écrite immédiatement, comme un
            check-in booléen. */}
        {tracking.type === 'CHECKLIST' && (
          <ul className="mb-4 flex flex-col gap-1.5">
            {tracking.items.map((item) => {
              const checked = checkedItems.includes(item.id);
              return (
                <li key={item.id}>
                  <button
                    onClick={() => void actions.toggleChecklistItem(item.id)}
                    aria-pressed={checked}
                    className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 text-left transition-colors hover:border-accent"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-[7px] border-2 transition-colors"
                      style={
                        checked
                          ? { background: habit.color, borderColor: habit.color, color: '#0F1115' }
                          : { borderColor: 'var(--color-ring-empty)' }
                      }
                    >
                      {checked && <Icon name="check" size={13} stroke={3} />}
                    </span>
                    <span
                      className={`min-w-0 flex-1 text-sm ${
                        checked ? 'text-faint line-through' : 'text-ink'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {/* Saisie manuelle : mode manuel classique, OU rattrapage d'un jour passé
            pour une habitude chrono (on ne chronomètre pas hier — on saisit les minutes). */}
        {tracking.type === 'QUANTITY' && (tracking.inputMode === 'manual' || !isToday) && (
          <div className="mb-4 flex gap-2">
            <input
              autoFocus
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`Ajouter (${tracking.unit})`}
              className="flex-1 rounded-xl border border-line bg-surface px-3.5 py-3 text-base text-ink outline-none placeholder:text-faint focus:border-accent"
            />
            <button
              onClick={() => void handleAddManual()}
              disabled={!amountValid}
              className="rounded-xl bg-accent px-5 text-sm font-medium text-frame disabled:opacity-40"
            >
              Ajouter
            </button>
          </div>
        )}
        {tracking.type === 'QUANTITY' && amount.trim() !== '' && !amountValid && (
          <p className="-mt-2 mb-4 text-[12px] text-[#E0709A]">
            Nombre entre 0 et {MAX_QUANTITY_VALUE.toLocaleString('fr-FR')} attendu.
          </p>
        )}

        {tracking.type === 'QUANTITY' && tracking.inputMode === 'timer' && isToday && (
          <div className="mb-4 flex flex-col items-center gap-3 rounded-xl border border-line bg-surface py-6">
            {finished ? (
              <>
                <div className="font-mono text-[36px] font-medium text-accent">
                  {formatElapsed(targetMs)}
                </div>
                <div className="text-sm font-semibold text-ink">Objectif atteint 🎉</div>
              </>
            ) : (
              <>
                <div className="font-mono text-[36px] font-medium text-ink">
                  {formatElapsed(elapsedMs)}
                  <span className="text-[20px] text-faint"> / {formatElapsed(targetMs)}</span>
                </div>
                {(running || paused) && (
                  <div className="h-1.5 w-40 overflow-hidden rounded-full bg-line">
                    <div
                      className={`h-full rounded-full bg-accent ${
                        running ? 'transition-[width] duration-1000 ease-linear' : ''
                      }`}
                      style={{ width: `${Math.min(100, (elapsedMs / targetMs) * 100)}%` }}
                    />
                  </div>
                )}
                {paused && (
                  <div className="text-xs font-medium text-faint">En pause</div>
                )}

                <div className="flex items-center gap-2">
                  {running ? (
                    <button
                      onClick={() => void handlePause()}
                      className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-ink"
                    >
                      Pause
                    </button>
                  ) : (
                    <button
                      onClick={() => void handleStartOrResume()}
                      className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-frame"
                    >
                      {paused ? 'Reprendre' : 'Démarrer'}
                    </button>
                  )}
                  {/* Arrêter reste possible EN PAUSE : on doit pouvoir
                      enregistrer son temps sans avoir à relancer le chrono. */}
                  {(running || paused) && (
                    <button
                      onClick={() => void handleStop()}
                      className="rounded-full bg-[#E0709A] px-6 py-2.5 text-sm font-semibold text-frame"
                    >
                      Arrêter
                    </button>
                  )}
                </div>

                {(running || paused) && (
                  <button
                    onClick={() => void handleCancelTimer()}
                    className="text-xs text-faint hover:text-muted"
                  >
                    Annuler sans enregistrer
                  </button>
                )}
              </>
            )}
          </div>
        )}

        <textarea
          value={note}
          onChange={(e) => setNoteText(e.target.value)}
          placeholder="Ajouter une note (optionnel)"
          rows={2}
          className="mb-4 w-full resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
        />

        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-line py-2.5 text-sm font-medium text-muted"
          >
            Fermer
          </button>
          {/* CHECKLIST comme BOOLEAN : aucun bouton de validation ne porte la
              note (les étapes s'écrivent au clic), il en faut donc un ici. */}
          {(tracking.type === 'BOOLEAN' || tracking.type === 'CHECKLIST') && (
            <button
              onClick={() => void handleSaveNoteOnly()}
              className="flex-1 rounded-xl bg-accent py-2.5 text-sm font-medium text-frame"
            >
              Enregistrer la note
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
