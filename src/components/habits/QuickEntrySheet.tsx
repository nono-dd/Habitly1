import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import {
  formatElapsed,
  formatNumber,
  quickAmounts,
  targetOf,
  trackingOf,
  unitFor,
} from '../../lib/tracking.ts';
import { unitName } from '../../constants/measures.ts';
import { parseQuantity, MAX_QUANTITY_VALUE } from '../../lib/validation.ts';
import { armTimerSound } from '../../lib/sound.ts';
import { dayKey } from '../../lib/frequency.ts';
import { SessionDatesUnavailable } from '../../lib/session.ts';
import { dayLine, effortMs, isTimer as timed, phaseAt, timerLimitMs, unitMs } from '../../lib/timer.ts';
import { announcePhase, finishTimer } from '../../hooks/useTimerAutoStop.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { confirmSaved } from '../../hooks/useNotice.ts';
import { useToday } from '../../hooks/useToday.ts';
import { leave, useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { DayChoicePicker, type DayStatus } from './DayChoice.tsx';
import { CancelSession, Digits, FocusTimer, recordedToday } from './FocusTimer.tsx';
import { Icon } from '../ui/Icon.tsx';
import { NumberInput } from '../ui/NumberInput.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import {
  Field,
  FieldError,
  IconButton,
  ProgressBar,
  SheetActions,
  linkButton,
  inputClass,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';

/**
 * Actions fermées sur l'identité de l'habitude/la date par l'appelant (même
 * philosophie de découplage que `HabitForm.onSubmit`) — ce composant ne connaît
 * jamais directement la couche persistance, ce qui permet de le réutiliser tel
 * quel pour les habitudes privées (chiffrées) comme pour les publiques.
 */
export interface QuickEntrySheetActions {
  /** Remplace le total du jour (0 = rien fait). */
  setQuantityValue: (value: number, note?: string) => Promise<void>;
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
  /** Ce que ce jour a été, et de quoi en décider autrement. Absent là où passer un
   *  jour n'existe pas (section privée). */
  day?: DayStatus | undefined;
  actions: QuickEntrySheetActions;
  onClose: () => void;
  /** Mène à la fiche de l'habitude : historique, réglages. */
  onOpenHabit?: (() => void) | undefined;
}

/** Saisie d'un jour : total, chronomètre, étapes, note. */
export function QuickEntrySheet({ habit, todayLog, forDate, day, actions, onClose, onOpenHabit }: QuickEntrySheetProps) {
  const tracking = trackingOf(habit);
  // Comparé au jour de `useToday`, jamais à l'horloge système directement (cf.
  // `useToday`) : sinon l'app ouverte à cheval sur minuit peut désaccorder ce
  // panneau (chrono affiché/masqué, libellé de jour) du reste de l'écran qui
  // l'a ouvert avec la même `forDate`.
  const today = useToday();
  const isToday = forDate === undefined || dayKey(forDate) === dayKey(today);
  const dayLabel = `${isToday ? 'aujourd’hui, ' : ''}${format(forDate ?? today, 'EEEE d MMMM', { locale: fr })}`;
  const currentValue = todayLog?.value ?? 0;
  /** Ce que le champ contient à l'ouverture : le total déjà noté. */
  const totalText = currentValue > 0 ? String(currentValue).replace('.', ',') : '';
  const [amount, setAmount] = useState(totalText);
  const [noteOpen, setNoteOpen] = useState(tracking.type === 'BOOLEAN' || !!todayLog?.note);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [note, setNoteText] = useState(todayLog?.note ?? '');
  const [now, setNow] = useState(() => Date.now());
  // `habit` est un instantané passé en prop (pas une souscription live) : après un
  // démarrage/arrêt déclenché PAR ce panneau, le prop ne se rafraîchit pas tout
  // seul. On garde donc un état local optimiste plutôt que de dépendre du prop
  // pour refléter le chronomètre en cours pendant que ce panneau reste ouvert.
  // Les DEUX champs d'état sont suivis : sans la banque, une pause remettrait
  // l'affichage à zéro alors que le temps est bien acquis en base.
  const [timerError,setTimerError]=useState('');
  const [localStartedAt, setLocalStartedAt] = useState(habit.activeTimerStartedAt);
  /** `undefined` = pas de banque du tout (chrono au repos). Sa PRÉSENCE — même à
   *  0 — signale la pause, exactement comme en base (cf. `timerState`). */
  const [localBankedMs, setLocalBankedMs] = useState(habit.timerAccumulatedMs);
  const [finished, setFinished] = useState(false);
  /** Séance au premier plan, par-dessus cette feuille. */
  const [focus, setFocus] = useState(false);
  /** Total du jour au départ ; figé à la fin, quand l'arrêt vient de l'augmenter. */
  const recordedNow = localStartedAt === habit.activeTimerStartedAt && habit.activeTimerStartedAt ? recordedToday(habit, todayLog) : currentValue;
  const recordedBefore = useRef(recordedNow);
  if (!finished) recordedBefore.current = recordedNow;
  const recorded = recordedBefore.current;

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
  const targetMs = timed(tracking) ? timerLimitMs(tracking, recorded) : 0;
  const phase = running ? phaseAt(tracking, recorded, elapsedMs) : null;
  useEffect(() => {
    if (phase) announcePhase(habit.id, phase);
  });
  const reached = running && targetMs > 0 && elapsedMs >= targetMs;

  // Objectif atteint pendant que le panneau est ouvert : arrêt auto + son, avec
  // le même arrêt partagé que le hook global (useTimerAutoStop) pour ne jamais
  // cumuler deux fois les minutes. Le panneau se referme après un court « bravo ».
  // Garde par ref SANS cleanup du setTimeout : `setFinished` fait retomber
  // `reached` au re-render suivant, un cleanup annulerait donc la fermeture.
  const finishHandled = useRef(false);
  useEffect(() => {
    if (!reached || finishHandled.current) return;
    finishHandled.current = true;
    setFinished(true);
    finishTimer(habit.id, () => actions.stopTimer(note.trim() || undefined))
      .then(() => window.setTimeout(() => closeRef.current(), 1600))
      .catch((error: unknown) => {
        setTimerError(error instanceof SessionDatesUnavailable ? error.message : 'Temps non enregistré. Réessaie.');
        setFinished(false);
      });

    // eslint-disable-next-line react-hooks/exhaustive-deps -- déclenché une seule fois, à l'atteinte
  }, [reached]);
  const isTimer = timed(tracking);
  /* Le chrono ne vaut que pour aujourd'hui : un jour passé se saisit en minutes. */
  const showTimer = isTimer && isToday;
  const session = running || paused || finished;
  /** Pendant une session, le total ne se corrige pas : l'arrêt va s'y ajouter. */
  const showTotal = tracking.type === 'QUANTITY' && !(showTimer && session);
  const amountChanged = showTotal && amount.trim() !== totalText;
  // Bornée par lib/validation. 0 est permis : « finalement, rien fait ».
  const amountNum = parseQuantity(amount, { allowZero: true });
  const form = useFormCheck({
    'saisie-quantite':
      amountChanged &&
      (amount.trim() === ''
        ? 'Écris un nombre.'
        : amountNum === null && `Indique un nombre entre 0 et ${formatNumber(MAX_QUANTITY_VALUE)}.`),
  });
  // Un nombre tapé mais pas enregistré ne compte pas : le dire avant de le perdre.
  useUnsavedGuard(amountChanged);
  /* `todayLog` est recalculé à chaque rendu depuis la requête live des logs
     (contrairement à `habit`, instantané figé — cf. plus haut) : cocher une
     étape se reflète donc ici sans état local optimiste. */
  const checkedItems = todayLog?.checkedItems ?? [];

  const noteChanged = note.trim() !== (todayLog?.note ?? '');

  /** Jointe à une saisie seulement si elle a changé : vidée, elle doit aussi partir. */
  const noteToSave = noteChanged ? note.trim() : undefined;

  /** La fermeture différée de fin de chrono peut suivre une fermeture à la main. */
  const closed = useRef(false);
  /** Fermer enregistre la note : dans cette feuille, chaque geste compte aussitôt. */
  function close() {
    if (closed.current) return;
    closed.current = true;
    if (noteToSave !== undefined) {
      void Promise.resolve(actions.setNote(noteToSave)).then(() =>
        confirmSaved(noteToSave ? 'Note enregistrée.' : 'Note effacée.'),
      );
    }
    onClose();
  }
  const closeSafely = () => leave(close);
  /** « Annuler » : rien de ce qui a été tapé n'est gardé. */
  function discard() {
    closed.current = true;
    onClose();
  }
  const closeRef = useRef(close);
  closeRef.current = close;

  /** Enregistre d'un coup le total et la note. */
  async function save() {
    if (amountChanged) await actions.setQuantityValue(amountNum!, noteToSave);
    else if (noteToSave !== undefined) {
      await actions.setNote(noteToSave);
      confirmSaved(noteToSave ? 'Note enregistrée.' : 'Note effacée.');
    }
    closed.current = true;
    onClose();
  }

  /** Ajout rapide : le nombre change sous les yeux, « Enregistrer » le garde. */
  function quickAdd(n: number) {
    const total = Number(((parseQuantity(amount, { allowZero: true }) ?? 0) + n).toFixed(6));
    setAmount(String(total).replace('.', ','));
  }

  /** Démarrer (à zéro) ou reprendre après une pause — la banque n'est vidée que
   *  par un vrai démarrage, `startTimer` s'en charge côté base. */
  async function handleStartOrResume() {
    armTimerSound(); // geste utilisateur : débloque l'audio pour la sonnerie de fin
    const startedAt = new Date().toISOString();
    setNow(new Date(startedAt).getTime()); // évite un affichage négatif avant le 1er tick
    setTimerError('');
    try {
      if (paused) await actions.resumeTimer();
      else {
        await actions.startTimer();
        setLocalBankedMs(undefined);
      }
      setLocalStartedAt(startedAt);
      setFocus(true);
    } catch (e) {
      setTimerError(e instanceof Error && e.message.startsWith('Une autre session') ? e.message : 'Démarrage impossible. Réessaie.');
    }
  }

  async function handlePause() {
    // La banque locale est figée AVANT de couper le segment, sinon l'affichage
    // retomberait à zéro le temps que l'écriture revienne.
    try {
      await actions.pauseTimer();
      setLocalBankedMs(elapsedMs);
      setLocalStartedAt(null);
      setTimerError('');
    } catch (error) {
      setTimerError(error instanceof SessionDatesUnavailable ? error.message : 'Pause non enregistrée. Réessaie.');
    }
  }

  async function handleStop() {
    try { await actions.stopTimer(note.trim() || undefined); }
    catch (error) { setTimerError(error instanceof SessionDatesUnavailable ? error.message : 'Temps non enregistré. Réessaie.');return; }
    // Trop court pour compter une minute, le chrono n'écrit rien : la note, si.
    if (noteToSave !== undefined) await actions.setNote(noteToSave);
    onClose();
  }

  async function handleCancelTimer() {
    try {
      await actions.cancelTimer();
      onClose();
    } catch { setTimerError('Session non annulée. Réessaie.'); }
  }

  const target = targetOf(tracking, todayLog);
  const unit = tracking.type === 'QUANTITY' ? tracking.unit : '';

  return (
    <Sheet labelledBy="saisie-titre" onClose={closeSafely}>
      <div className="mb-6 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="saisie-titre" className="titre break-words text-[22px] leading-tight text-ink">
            {habit.name}
          </h2>
          <div className="mt-1 text-sm text-muted first-letter:uppercase">{dayLabel}</div>
        </div>
        <IconButton icon="x" label="Fermer" onClick={closeSafely} className="-mr-2.5 -mt-2.5 text-ink hover:bg-pressed" />
      </div>
      {timerError && <div className="mb-4"><FieldError>{timerError}</FieldError></div>}

      {tracking.type === 'CHECKLIST' && (
        /* Chaque étape s'écrit au tap ; le jour se valide quand la dernière tombe. */
        <ul className="ts mb-6">
          {tracking.items.map((item) => {
            const checked = checkedItems.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  onClick={() => void actions.toggleChecklistItem(item.id)}
                  aria-pressed={checked}
                  className="tp !text-ink"
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-6 shrink-0 items-center justify-center rounded-[6px] border-2 ${
                      checked ? 'border-progress bg-progress' : 'border-control bg-surface'
                    }`}
                  >
                    {checked && <Icon name="check" size={18} stroke={3} />}
                  </span>
                  <span className="min-w-0 flex-1 break-words font-medium">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {isTimer && showTimer && (
        <div className="mb-6 rounded-[20px] bg-surface p-4">
          {session && (
            <>
              {phase && (
                <div className="mb-1 text-center text-sm font-semibold text-ink">
                  {phase.kind === 'rest' ? 'Repos' : 'Effort'} · série {phase.round} sur {phase.rounds}
                </div>
              )}
              <Digits ms={finished ? targetMs : elapsedMs} />
              <div className="mt-1 text-center text-sm text-muted">
                {finished ? 'Objectif atteint 🎉' : `sur ${formatElapsed(targetMs)}`}
              </div>
              {paused && <div className="mt-1 text-center text-sm font-semibold text-ink">En pause</div>}
              {!finished && recorded > 0 && <div className="mt-1 text-center text-sm text-muted">{dayLine(tracking, recorded)}</div>}
              <div className="my-4">
                <ProgressBar pct={finished ? 100 : Math.min(100, (((recorded < tracking.target ? recorded * unitMs(tracking.unit) : 0) + effortMs(tracking.intervals, elapsedMs)) / (tracking.target * unitMs(tracking.unit))) * 100)} />
              </div>
            </>
          )}
          {!finished && !confirmingCancel && (
            <div className="flex gap-3">
              {running ? (
                <button onClick={() => void handlePause()} className={`${secondaryButton} flex-1`}>
                  Pause
                </button>
              ) : (
                <button onClick={() => void handleStartOrResume()} className={`${paused ? secondaryButton : primaryButton} flex-1`}>
                  {!paused && <Icon name="play" size={20} />}
                  {paused ? 'Reprendre' : 'Démarrer'}
                </button>
              )}
              {/* Arrêter reste possible EN PAUSE : enregistrer son temps ne doit
                  pas demander de relancer le chrono. */}
              {(running || paused) && (
                <button onClick={() => void handleStop()} className={`${primaryButton} flex-1`}>
                  Arrêter
                </button>
              )}
            </div>
          )}
          {(running || paused) &&
            (confirmingCancel ? (
              <CancelSession onConfirm={() => void handleCancelTimer()} onKeep={() => setConfirmingCancel(false)} />
            ) : (
              <div className="mt-1 flex flex-wrap justify-between gap-x-4">
                <button onClick={() => setFocus(true)} className={linkButton}>Plein écran</button>
                <button onClick={() => setConfirmingCancel(true)} className={linkButton}>
                  Annuler la session
                </button>
              </div>
            ))}
        </div>
      )}

      {/* « Fait / pas fait » se décide là ; ailleurs, le choix du jour vient après la saisie. */}
      {day && tracking.type === 'BOOLEAN' && <DayChoicePicker habit={habit} day={day} />}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(save);
        }}
      >
        {showTotal && (
          <div className="mb-5">
            <Field
              label="Total du jour"
              hint={`Cible : ${formatNumber(target)} ${unitFor(target, unit)}`}
              htmlFor="saisie-quantite"
              error={form.error('saisie-quantite')}
            >
              <NumberInput
                {...form.field('saisie-quantite')}
                onFocus={(e) => e.currentTarget.select()}
                value={amount}
                onChange={setAmount}
                unit={unitName(unit)}
                className="max-w-[220px]"
              />
            </Field>
            {!showTimer && (
              <div className="mt-3 flex flex-wrap gap-2">
                {quickAmounts(target, unit).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => quickAdd(n)}
                    aria-label={`Ajouter ${formatNumber(n)} ${unitFor(n, unit)}`}
                    className={`${secondaryButton} !min-h-11 !px-4`}
                  >
                    +{formatNumber(n)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {noteOpen ? (
          <Field label="Note du jour" optional htmlFor="saisie-note">
            <textarea
              id="saisie-note"
              value={note}
              onChange={(e) => setNoteText(e.target.value)}
              rows={3}
              className={`${inputClass} resize-none`}
            />
          </Field>
        ) : (
          <button type="button" className={linkButton} onClick={() => setNoteOpen(true)}>
            <Icon name="plus" size={20} />
            Ajouter une note
          </button>
        )}

        <SheetActions label="Enregistrer" onCancel={discard} />
      </form>

      {day && tracking.type !== 'BOOLEAN' && (
        <div className="mt-6 border-t border-control pt-4 [&>div]:mb-0">
          <DayChoicePicker habit={habit} day={day} />
        </div>
      )}

      {onOpenHabit && (
        <div className="mt-6 border-t border-control pt-3">
          <button type="button" className={linkButton} onClick={() => leave(onOpenHabit)}>
            <Icon name="dots" size={20} stroke={2.4} />
            Fiche et paramètres de l’habitude
          </button>
        </div>
      )}
      {focus && session && (
        <FocusTimer
          habit={habit}
          recorded={recorded}
          elapsed={elapsedMs}
          paused={paused}
          finished={finished}
          error={timerError || undefined}
          pause={() => void handlePause()}
          resume={() => void handleStartOrResume()}
          stop={() => void handleStop()}
          cancel={() => void handleCancelTimer()}
          onReduce={() => (finished ? close() : setFocus(false))}
        />
      )}
    </Sheet>
  );
}
