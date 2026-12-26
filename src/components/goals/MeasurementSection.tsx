import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Measurement } from '../../db/types.ts';
import {
  addMeasurement,
  deleteMeasurement,
  restoreMeasurement,
  updateMeasurement,
} from '../../hooks/useMeasurements.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { confirmSaved, useUndoDelete } from '../../hooks/useNotice.ts';
import { useToday } from '../../hooks/useToday.ts';
import { leave, useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { dayKey } from '../../lib/frequency.ts';
import { sortMeasurements } from '../../lib/goals.ts';
import { formatNumber, plural, unitFor } from '../../lib/tracking.ts';
import { MAX_QUANTITY_VALUE, parseSignedNumber } from '../../lib/validation.ts';
import { NumberInput } from '../ui/NumberInput.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import {
  Field,
  IconButton,
  SheetActions,
  inputClass,
  primaryButton,
} from '../ui/kit.tsx';

/** Relevés montrés d'emblée : les plus récents, ceux qu'on vient corriger. */
const SHOWN = 5;

/** Ce qui ne va pas dans une valeur relevée, ou `false`. */
const valueProblem = (raw: string) =>
  raw.trim() === ''
    ? 'Écris la valeur relevée.'
    : parseSignedNumber(raw) === null &&
      `Indique un nombre entre −${formatNumber(MAX_QUANTITY_VALUE)} et ${formatNumber(MAX_QUANTITY_VALUE)}.`;

/** Relevés d'un objectif chiffré : en ajouter un, corriger ou supprimer les autres. */
export function MeasurementSection({
  goalId,
  unit,
  measurements,
  fed = false,
}: {
  goalId: string;
  unit: string;
  measurements: Measurement[];
  /** Une habitude ajoute déjà ses quantités : le relevé ne sert qu'à recaler le total. */
  fed?: boolean;
}) {
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<Measurement | null>(null);
  const form = useFormCheck({ 'nouveau-releve': valueProblem(value) });
  useUnsavedGuard(value.trim() !== '' || note.trim() !== '');

  const remove = useUndoDelete(deleteMeasurement, restoreMeasurement, (n) =>
    n > 1 ? `${n} relevés supprimés.` : 'Relevé supprimé.',
  );

  const recent = sortMeasurements(measurements).reverse();
  const shown = showAll ? recent : recent.slice(0, SHOWN);

  async function handleAdd() {
    await addMeasurement(goalId, new Date(), parseSignedNumber(value)!, note.trim() || undefined);
    setValue('');
    setNote('');
    confirmSaved('Relevé ajouté.');
  }

  return (
    <div className="rounded-card bg-surface p-4">
      <h2 className="mb-3 text-lg font-extrabold tracking-tight text-ink">
        {fed ? 'Recaler le total' : 'Ajouter un relevé'}
      </h2>
      {fed && (
        <p className="-mt-2 mb-3 text-sm text-muted">
          Facultatif. Ce total vaut pour toute la journée : l’habitude s’y ajoute à partir de demain.
        </p>
      )}
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(handleAdd);
        }}
      >
        <Field label={fed ? 'Total à ce jour' : 'Valeur'} htmlFor="nouveau-releve" error={form.error('nouveau-releve')}>
          <NumberInput {...form.field('nouveau-releve')} value={value} onChange={setValue} unit={unit} />
        </Field>
        <Field label="Note" optional htmlFor="nouveau-releve-note">
          <input
            id="nouveau-releve-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
          />
        </Field>
        <button type="submit" className={`${primaryButton} sm:self-start`}>
          Ajouter
        </button>
      </form>

      {recent.length > 0 && (
        <>
          <h3 className="mb-1 mt-6 text-base font-bold text-ink">Tes relevés</h3>
          <ul>
            {shown.map((m, i) => {
              const day = format(parseISO(m.date), 'd MMMM yyyy', { locale: fr });
              const amount = `${formatNumber(m.value)} ${unitFor(m.value, unit)}`;
              return (
                <li key={m.id} className={`flex items-center gap-1 py-1 ${i > 0 ? 'border-t border-line' : ''}`}>
                  <div className="min-w-0 flex-1 py-1">
                    <span className="text-base font-semibold text-ink">{amount}</span>
                    <span className="ml-2 text-sm text-muted">{day}</span>
                    {m.note && <p className="break-words text-sm text-muted">{m.note}</p>}
                  </div>
                  <IconButton icon="pen" label={`Corriger : ${amount}, ${day}`} onClick={() => setEditing(m)} />
                  <IconButton icon="trash" label={`Supprimer : ${amount}, ${day}`} onClick={() => void remove(m.id)} />
                </li>
              );
            })}
          </ul>
          {recent.length > SHOWN && (
            <button
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className="min-h-11 text-sm font-semibold text-muted underline decoration-control underline-offset-4 hover:text-ink"
            >
              {showAll ? 'Voir moins' : `Voir les ${plural(recent.length, 'relevé')}`}
            </button>
          )}
        </>
      )}

      {editing && <MeasurementSheet measurement={editing} unit={unit} onClose={() => setEditing(null)} />}
    </div>
  );
}

function MeasurementSheet({
  measurement,
  unit,
  onClose,
}: {
  measurement: Measurement;
  unit: string;
  onClose: () => void;
}) {
  const initial = String(measurement.value).replace('.', ',');
  const today = dayKey(useToday());
  const [value, setValue] = useState(initial);
  const [date, setDate] = useState(measurement.date);
  const [note, setNote] = useState(measurement.note ?? '');

  // Un relevé futur resterait le « dernier » quoi qu'on relève ensuite.
  const dateOk = date !== '' && (date <= today || date === measurement.date);
  const form = useFormCheck({
    'releve-valeur': valueProblem(value),
    'releve-jour': !dateOk && 'Choisis aujourd’hui ou un jour passé.',
  });

  useUnsavedGuard(
    value !== initial || date !== measurement.date || note.trim() !== (measurement.note ?? ''),
  );

  async function handleSave() {
    await updateMeasurement(measurement.id, { date, value: parseSignedNumber(value)!, note: note.trim() });
    confirmSaved('Relevé corrigé.');
    onClose();
  }

  const close = () => leave(onClose);

  return (
    <Sheet labelledBy="releve-titre" onClose={close}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(handleSave);
        }}
      >
        <h2 id="releve-titre" className="mb-5 text-xl font-extrabold tracking-tight text-ink">
          Corriger le relevé
        </h2>
        <div className="flex flex-col gap-5">
          <Field label="Valeur" htmlFor="releve-valeur" error={form.error('releve-valeur')}>
            <NumberInput
              {...form.field('releve-valeur')}
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              value={value}
              onChange={setValue}
              unit={unit}
            />
          </Field>
          <Field label="Jour" htmlFor="releve-jour" error={form.error('releve-jour')}>
            <input
              {...form.field('releve-jour')}
              type="date"
              value={date}
              max={today}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Note" optional htmlFor="releve-note">
            <input
              id="releve-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <SheetActions label="Enregistrer" onCancel={close} />
      </form>
    </Sheet>
  );
}
