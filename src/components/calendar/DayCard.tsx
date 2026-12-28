import { useState } from 'react';
import { format, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import type { DayChoice } from '../../hooks/useHabits.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import type { DayState } from '../../lib/dayState.ts';
import { dayTotalOn, dayVerdict, hasQuotaOn } from '../../lib/dayWords.ts';
import { dayKey } from '../../lib/frequency.ts';
import { formatNumber } from '../../lib/tracking.ts';
import { MAX_QUANTITY_VALUE, parseQuantity } from '../../lib/validation.ts';
import { trackingOn } from '../../lib/versions.ts';
import { unitName } from '../../constants/measures.ts';
import { DayChoicePicker } from '../habits/DayChoice.tsx';
import { Icon } from '../ui/Icon.tsx';
import { NumberInput } from '../ui/NumberInput.tsx';
import { Field, FieldError, linkButton, primaryButton, secondaryButton } from '../ui/kit.tsx';

/** « Aujourd'hui », « Hier », « Lundi 21 décembre ». */
export function dayName(date: Date, today: Date): string {
  const key = dayKey(date);
  if (key === dayKey(today)) return 'Aujourd’hui';
  if (key === dayKey(subDays(today, 1))) return 'Hier';
  const name = format(date, date.getFullYear() === today.getFullYear() ? 'EEEE d MMMM' : 'EEEE d MMMM yyyy', { locale: fr });
  return name[0]!.toUpperCase() + name.slice(1);
}

export interface DayActions {
  /** Remplace le total du jour. */
  setValue: (value: number) => Promise<void>;
  choose: (choice: DayChoice) => Promise<void>;
  /** Feuille complète : note, étapes, chronomètre. */
  openSheet: () => void;
}

/** Un jour d'une habitude, corrigé sur place. */
export function DayCard({
  habit,
  log,
  date,
  title,
  state,
  streak,
  canSkip = true,
  actions,
}: {
  habit: Habit;
  log: HabitLog | undefined;
  date: Date;
  /** Le jour dans un calendrier, l'habitude dans l'historique d'un jour. */
  title: string;
  state: DayState;
  streak: number;
  canSkip?: boolean;
  actions: DayActions;
}) {
  const key = dayKey(date);
  const tracking = trackingOn(habit, key);
  const [editing, setEditing] = useState(false);
  const total = dayTotalOn(habit, key, log);
  const verdict = dayVerdict(state, hasQuotaOn(habit, date));
  const known = state !== 'rest' || (log?.value ?? 0) > 0;

  return (
    <div className="rounded-card border border-control text-ink">
      <div className="flex min-h-16 items-center gap-3 py-2 pl-4 pr-2">
        <Icon name={habit.icon} size={22} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="break-words text-base font-bold leading-snug">{title}</div>
          <div className="flex items-start gap-1.5 text-sm">
            {state === 'done' && <Icon name="check" size={16} stroke={2.8} className="mt-0.5 shrink-0" />}
            <span className="min-w-0">{[known && total, verdict].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
        {!editing && (
          <button
            type="button"
            aria-label={`Corriger ${title}`}
            onClick={() => (tracking.type === 'CHECKLIST' ? actions.openSheet() : setEditing(true))}
            className={`${secondaryButton} !px-3.5`}
          >
            Corriger
          </button>
        )}
      </div>
      {editing && (
        <div className="border-t border-line px-4 pb-4 pt-3">
          <Correction
            habit={habit}
            unit={tracking.type === 'QUANTITY' ? unitName(tracking.unit) : null}
            value={log?.value ?? 0}
            day={{ state, streak, onChoose: actions.choose }}
            canSkip={canSkip}
            save={actions.setValue}
            close={() => setEditing(false)}
            openSheet={() => {
              setEditing(false);
              actions.openSheet();
            }}
            hasNote={!!log?.note}
          />
        </div>
      )}
    </div>
  );
}

function Correction({
  habit,
  unit,
  value,
  day,
  canSkip,
  save,
  close,
  openSheet,
  hasNote,
}: {
  habit: Habit;
  /** `null` : fait ou non, rien à écrire. */
  unit: string | null;
  value: number;
  day: { state: DayState; streak: number; onChoose: (choice: DayChoice) => Promise<void> };
  canSkip: boolean;
  save: (value: number) => Promise<void>;
  close: () => void;
  openSheet: () => void;
  hasNote: boolean;
}) {
  const initial = value > 0 ? String(value).replace('.', ',') : '';
  const [text, setText] = useState(initial);
  const [failed, setFailed] = useState(false);
  const changed = unit !== null && text.trim() !== initial;
  const amount = parseQuantity(text, { allowZero: true });
  useUnsavedGuard(changed);
  const form = useFormCheck({
    'total-du-jour':
      changed && (text.trim() === '' ? 'Écris un nombre.' : amount === null && `Indique un nombre entre 0 et ${formatNumber(MAX_QUANTITY_VALUE)}.`),
  });

  async function attempt(action: () => Promise<void>) {
    setFailed(false);
    try {
      await action();
      close();
    } catch {
      setFailed(true);
    }
  }

  const note = (
    <button type="button" className={linkButton} onClick={openSheet}>
      <Icon name={hasNote ? 'pen' : 'plus'} size={20} />
      {hasNote ? 'Relire la note' : 'Ajouter une note'}
    </button>
  );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void form.submit(() => attempt(async () => { if (changed) await save(amount!); }));
      }}
    >
      {failed && <div className="mb-3"><FieldError>Correction non enregistrée. Réessaie.</FieldError></div>}
      {unit !== null && (
        <>
          <Field label="Total du jour" htmlFor="total-du-jour" error={form.error('total-du-jour')}>
            <NumberInput {...form.field('total-du-jour')} autoFocus value={text} onChange={setText} unit={unit} className="max-w-[220px]" />
          </Field>
          <div className="my-3 flex flex-wrap gap-2">
            <button type="submit" className={primaryButton}>Enregistrer</button>
            <button type="button" className={secondaryButton} onClick={close}>Annuler</button>
          </div>
        </>
      )}
      <div className="[&>div]:mb-2">
        <DayChoicePicker habit={habit} day={{ ...day, onChoose: (choice) => attempt(() => day.onChoose(choice)) }} canSkip={canSkip} />
      </div>
      {unit === null ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          {note}
          <button type="button" className={linkButton} onClick={close}>Annuler</button>
        </div>
      ) : (
        note
      )}
    </form>
  );
}
