import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import {
  formatNumber,
  progressPct,
  quickAmounts,
  targetOf,
  timerTargetMs,
  trackingOf,
  unitFor,
} from '../../lib/tracking.ts';
import { unitName } from '../../constants/measures.ts';
import { parseQuantity, MAX_QUANTITY_VALUE } from '../../lib/validation.ts';
import { armTimerSound } from '../../lib/sound.ts';
import { dayKey } from '../../lib/frequency.ts';
import { SessionDatesUnavailable } from '../../lib/session.ts';
import { finishTimer } from '../../hooks/useTimerAutoStop.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { confirmSaved } from '../../hooks/useNotice.ts';
import { useToday } from '../../hooks/useToday.ts';
import { leave, useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { DayChoicePicker, type DayStatus } from './DayChoice.tsx';
import { Icon } from '../ui/Icon.tsx';
import { NumberInput } from '../ui/NumberInput.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import {
  Field,
  HabitTile,
  IconButton,
  ProgressBar,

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
  addQuantityValue: (amount: number, note?: string) => Promise<void>;
  /** Remplace le total du jour (0 = rien fait), au lieu de s'y ajouter. */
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
}

/** Saisie d'un jour : quantité (ajout ou correction), chronomètre, étapes, note. */
export function QuickEntrySheet({ habit, todayLog, forDate, day, actions, onClose }: QuickEntrySheetProps) {
  const tracking = trackingOf(habit);
  // Comparé au jour de `useToday`, jamais à l'horloge système directement (cf.
  // `useToday`) : sinon l'app ouverte à cheval sur minuit peut désaccorder ce
  // panneau (chrono affiché/masqué, libellé de jour) du reste de l'écran qui
  // l'a ouvert avec la même `forDate`.
  const today = useToday();
  const isToday = forDate === undefined || dayKey(forDate) === dayKey(today);
  const dayLabel = isToday ? 'aujourd’hui' : format(forDate!, 'EEEE d MMMM', { locale: fr });
  const [amount, setAmount] = useState('');
  /** Le champ REMPLACE le total du jour au lieu de s'y ajouter. */
  const [correcting, setCorrecting] = useState(false);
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
  // Bornée par lib/validation. Corriger accepte 0 : « finalement, rien fait ».
  const amountNum = parseQuantity(amount, { allowZero: correcting });
  const form = useFormCheck({
    'saisie-quantite':
      amount.trim() === ''
        ? 'Écris un nombre.'
        : amountNum === null &&
          `Indique un nombre ${correcting ? 'entre 0 et' : 'plus grand que 0, jusqu’à'} ${formatNumber(MAX_QUANTITY_VALUE)}.`,
  });
  const currentValue = todayLog?.value ?? 0;
  /** Ce que le champ contient à l'ouverture de la correction. */
  const totalText = currentValue > 0 ? String(currentValue).replace('.', ',') : '';
  // Un nombre tapé mais pas ajouté ne compte pas : le dire avant de le perdre.
  useUnsavedGuard(amount.trim() !== (correcting ? totalText : ''));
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
  const closeRef = useRef(close);
  closeRef.current = close;

  async function handleAddManual() {
    await actions.addQuantityValue(amountNum!, noteToSave);
    onClose();
  }

  /** Ajout rapide : la feuille reste ouverte, on voit le total monter — et on
   *  peut taper deux fois. */
  async function handleQuickAdd(value: number) {
    await actions.addQuantityValue(value, noteToSave);
  }

  function startCorrection() {
    setAmount(totalText);
    setCorrecting(true);
    form.forget();
  }

  function cancelCorrection() {
    setAmount('');
    setCorrecting(false);
    form.forget();
  }

  /** La feuille reste ouverte : le nouveau total confirme la correction. */
  async function handleCorrect() {
    await actions.setQuantityValue(amountNum!, noteToSave);
    cancelCorrection();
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
    if (!window.confirm('Annuler la session et perdre le temps mesuré ?')) return;
    try {
      await actions.cancelTimer();
      onClose();
    } catch { setTimerError('Session non annulée. Réessaie.'); }
  }

  const isTimer = tracking.type === 'QUANTITY' && tracking.inputMode === 'timer';
  /* Le chrono ne vaut que pour aujourd'hui : un jour passé se saisit en minutes. */
  const showTimer = isTimer && isToday;
  const target = targetOf(tracking, todayLog);

  return (
    <Sheet labelledBy="saisie-titre" onClose={closeSafely}>
      {timerError&&<p role="alert" className="text-danger">{timerError}</p>}
      <div className="mb-5 flex items-center gap-3">
        <HabitTile habit={habit} />
        <div className="min-w-0 flex-1">
          <h2 id="saisie-titre" className="text-lg font-extrabold leading-tight tracking-tight text-ink">
            {habit.name}
          </h2>
          <div className="mt-0.5 text-sm text-muted first-letter:uppercase">{dayLabel}</div>
        </div>
        <IconButton icon="x" label="Fermer" onClick={closeSafely} />
      </div>

      {tracking.type === 'CHECKLIST' && (
        /* Chaque étape s'écrit au tap ; le jour se valide quand la dernière tombe. */
        <ul className="mb-5 flex flex-col gap-2">
          {tracking.items.map((item) => {
            const checked = checkedItems.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  onClick={() => void actions.toggleChecklistItem(item.id)}
                  aria-pressed={checked}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-card px-4 py-3 text-left text-base font-medium transition-colors ${
                    checked ? 'text-on-color' : 'bg-surface text-ink'
                  }`}
                  style={checked ? { background: habit.color } : undefined}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-inner border-2 ${
                      checked ? 'border-on-color bg-on-color' : 'border-control'
                    }`}
                    style={checked ? { color: habit.color } : undefined}
                  >
                    {checked && <Icon name="check" size={14} stroke={3.2} />}
                  </span>
                  <span className="min-w-0 flex-1">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {tracking.type === 'QUANTITY' && (
        <div className="mb-5 rounded-card bg-surface p-4">
          {showTimer && (running || paused || finished) ? (
            <div className="text-center">
              <Digits ms={finished ? targetMs : elapsedMs} />
              <div className="mt-1 text-sm text-muted">
                {finished ? 'Objectif atteint 🎉' : `sur ${formatElapsed(targetMs)}`}
              </div>
              {paused && <div className="mt-1 text-sm font-semibold text-ink">En pause</div>}
            </div>
          ) : (
            <p aria-live="polite" className="flex items-baseline gap-2">
              <span className="text-5xl font-extrabold leading-none tracking-tighter text-ink">
                {formatNumber(currentValue)}
              </span>
              <span className="text-lg text-muted">
                sur {formatNumber(target)} {unitFor(target, tracking.unit)}
              </span>
            </p>
          )}
          <div className="mt-4">
            <ProgressBar
              color={habit.color}
              pct={
                running || paused
                  ? Math.min(100, (elapsedMs / targetMs) * 100)
                  : finished
                    ? 100
                    : progressPct(tracking, currentValue)
              }
            />
          </div>

          {showTimer && !finished && !correcting && (
            <div className="mt-4 flex gap-2">
              {running ? (
                <button onClick={() => void handlePause()} className={`${secondaryButton} flex-1`}>
                  Pause
                </button>
              ) : (
                <button onClick={() => void handleStartOrResume()} className={`${primaryButton} flex-1`}>
                  <Icon name="play" size={18} />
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
          {(running || paused) && (
            <button
              onClick={() => void handleCancelTimer()}
              className="mx-auto mt-2 block min-h-10 px-3 text-sm font-medium text-muted hover:text-ink"
            >
              Annuler sans enregistrer
            </button>
          )}

          {!showTimer && !correcting && (
            <div className="mt-4 flex gap-2">
              {quickAmounts(target, tracking.unit).map((n) => (
                <button
                  key={n}
                  onClick={() => void handleQuickAdd(n)}
                  aria-label={`Ajouter ${formatNumber(n)} ${unitFor(n, tracking.unit)}`}
                  className={`${secondaryButton} min-w-0 flex-1 px-2`}
                >
                  +{formatNumber(n)}
                </button>
              ))}
            </div>
          )}

          {(!showTimer || correcting) && (
            <form
              noValidate
              className="mt-4"
              onSubmit={(e) => {
                e.preventDefault();
                void form.submit(correcting ? handleCorrect : handleAddManual);
              }}
            >
              <Field
                label={correcting ? 'Nouveau total' : 'Autre quantité'}
                htmlFor="saisie-quantite"
                error={form.error('saisie-quantite')}
              >
                <div className="flex gap-2">
                  <NumberInput
                    {...form.field('saisie-quantite')}
                    key={correcting ? 'corriger' : 'ajouter'}
                    autoFocus={correcting}
                    onFocus={(e) => e.currentTarget.select()}
                    value={amount}
                    onChange={setAmount}
                    unit={unitName(tracking.unit)}
                    className="flex-1"
                  />
                  <button type="submit" className={primaryButton}>
                    {correcting ? 'Corriger' : 'Ajouter'}
                  </button>
                </div>
              </Field>
            </form>
          )}

          {!running && !paused && !finished && (correcting || currentValue > 0 || showTimer) && (
            <button
              onClick={correcting ? cancelCorrection : startCorrection}
              className="mt-2 min-h-10 text-sm font-semibold text-muted underline decoration-control underline-offset-4 hover:text-ink"
            >
              {correcting
                ? 'Annuler la correction'
                : currentValue > 0
                  ? 'Corriger le total'
                  : 'Saisir le temps à la main'}
            </button>
          )}
        </div>
      )}

      {day && <DayChoicePicker habit={habit} day={day} />}

      <Field label="Note du jour" optional htmlFor="saisie-note">
        <textarea
          id="saisie-note"
          aria-describedby="saisie-note-aide"
          value={note}
          onChange={(e) => setNoteText(e.target.value)}
          rows={2}
          className={`${inputClass} resize-none`}
        />
        <p id="saisie-note-aide" className="mt-1 text-sm text-muted">
          Elle s’enregistre quand tu fermes.
        </p>
      </Field>
    </Sheet>
  );
}

/** Temps affiché chiffre par chiffre, dans des cases de même largeur : DM Sans
 *  n'a pas de chiffres tabulaires, le compteur tremblerait à chaque seconde. */
function Digits({ ms }: { ms: number }) {
  const text = formatElapsed(ms);
  return (
    <div
      role="timer"
      aria-label={text}
      className="flex justify-center text-6xl font-extrabold leading-none tracking-tighter text-ink"
    >
      {[...text].map((c, i) => (
        <span key={i} aria-hidden="true" className={`text-center ${c === ':' ? 'w-[0.3em]' : 'w-[0.62em]'}`}>
          {c}
        </span>
      ))}
    </div>
  );
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
