import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Goal, Measurement } from '../../db/types.ts';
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
import { dayKey, longDay } from '../../lib/frequency.ts';
import { sortMeasurements, unlikelyReading } from '../../lib/goals.ts';
import { formatNumber, plural, unitFor } from '../../lib/tracking.ts';
import { MAX_QUANTITY_VALUE, parseSignedNumber } from '../../lib/validation.ts';
import { NumberInput } from '../ui/NumberInput.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import { Icon } from '../ui/Icon.tsx';
import {
  Field,
  SheetActions,
  inputClass,
  linkButton,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';

/** Relevés montrés d'emblée : les plus récents, ceux qu'on vient corriger. */
const SHOWN = 5;

/** Ce qui ne va pas dans une valeur relevée, ou `false`. */
const valueProblem = (raw: string) =>
  raw.trim() === ''
    ? 'Écris la valeur relevée.'
    : parseSignedNumber(raw) === null &&
      `Indique un nombre entre −${formatNumber(MAX_QUANTITY_VALUE)} et ${formatNumber(MAX_QUANTITY_VALUE)}.`;

type Quantitative = Extract<Goal['tracking'], { type: 'QUANTITATIVE' }>;

const withUnit = (n: number, unit: string) => `${formatNumber(n)} ${unitFor(n, unit)}`;

/** Une valeur improbable se confirme : sans cela, « 10 » vers 90 kg fêterait une réussite. */
function UnlikelyDialog({
  tracking,
  value,
  last,
  onKeep,
  onFix,
}: {
  tracking: Quantitative;
  value: number;
  last: number | undefined;
  onKeep: () => Promise<void>;
  onFix: () => void;
}) {
  const { unit, startValue, targetValue } = tracking;
  return (
    <ConfirmDialog
      title={`${withUnit(value, unit)}, c’est bien ça ?`}
      message={`${last === undefined ? `Tu pars de ${withUnit(startValue, unit)}` : `Ta dernière valeur est ${withUnit(last, unit)}`} et tu vises ${withUnit(targetValue, unit)}. Note ton total du jour, pas ce que tu as gagné ou perdu.`}
      confirmLabel={`Garder ${withUnit(value, unit)}`}
      cancelLabel="Corriger"
      onConfirm={onKeep}
      onCancel={onFix}
    />
  );
}

/** Relevés d'un objectif chiffré : en ajouter un, corriger ou supprimer les autres. */
export function MeasurementSection({
  goalId,
  tracking,
  measurements,
  last,
  fed = false,
  closed = false,
}: {
  goalId: string;
  tracking: Quantitative;
  measurements: Measurement[];
  /** Dernière valeur connue, apports de l'habitude compris. */
  last: number | undefined;
  /** Clôturé : son résultat ne bouge plus, il faut d'abord le rouvrir. */
  closed?: boolean;
  /** Une habitude ajoute déjà ses quantités : le relevé ne sert qu'à recaler le total. */
  fed?: boolean;
}) {
  const { unit } = tracking;
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [asking, setAsking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [editing, setEditing] = useState<Measurement | null>(null);
  const form = useFormCheck({ 'nouveau-releve': valueProblem(value) });
  const today = useToday();
  useUnsavedGuard(adding && (value.trim() !== '' || note.trim() !== ''));

  // Ici et pas dans la feuille : elle se ferme, et « Annuler » doit lui survivre.
  const remove = useUndoDelete(deleteMeasurement, restoreMeasurement, (n) =>
    n > 1 ? `${n} valeurs supprimées.` : 'Valeur supprimée.',
  );

  const recent = sortMeasurements(measurements).reverse();
  const shown = showAll ? recent : recent.slice(0, SHOWN);

  async function handleAdd() {
    if (unlikelyReading(tracking, last, parseSignedNumber(value)!)) setAsking(true);
    else await add();
  }
  async function add() {
    await addMeasurement(goalId, new Date(), parseSignedNumber(value)!, note.trim() || undefined);
    stop();
    confirmSaved('Valeur notée.');
  }
  function stop() {
    setAsking(false);
    setAdding(false);
    setValue('');
    setNote('');
    form.forget();
  }

  return (
    <section>
      {closed ? null : adding ? (
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void form.submit(handleAdd);
          }}
        >
          <Field
            label={fed ? 'Total à ce jour' : 'Valeur'}
            hint={
              fed
                ? 'Ce total vaut pour toute la journée : l’habitude s’y ajoute à partir de demain.'
                : `Ton total aujourd’hui, pas la différence. ${last === undefined ? `Départ : ${withUnit(tracking.startValue, unit)}` : `Dernière valeur : ${withUnit(last, unit)}`}.`
            }
            htmlFor="nouveau-releve"
            error={form.error('nouveau-releve')}
          >
            <div className="max-w-[260px]">
              <NumberInput {...form.field('nouveau-releve')} autoFocus value={value} onChange={setValue} unit={unit} />
            </div>
          </Field>
          <Field label="Note" optional htmlFor="nouveau-releve-note">
            <input id="nouveau-releve-note" value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
          </Field>
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={primaryButton}>Enregistrer</button>
            <button type="button" className={secondaryButton} onClick={stop}>Annuler</button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={fed ? linkButton : primaryButton}>
          <Icon name={fed ? 'pen' : 'plus'} size={20} />
          {fed ? 'Recaler le total' : 'Noter une valeur'}
        </button>
      )}

      {recent.length > 0 && (
        <>
          <h2 className="mb-2.5 mt-7 text-base font-semibold text-ink">Valeurs notées</h2>
          <ul className="overflow-hidden rounded-[20px] bg-surface">
            {shown.map((m, i) => {
              const amount = withUnit(m.value, unit);
              const day = format(parseISO(m.date), 'd MMMM yyyy', { locale: fr });
              return (
                <li key={m.id} className={`flex items-center gap-3 px-4 py-1.5 ${i > 0 ? 'border-t border-line' : ''}`}>
                  <div className="min-w-0 flex-1 py-1">
                    <span className="block text-base font-semibold leading-snug text-ink">{amount}</span>
                    <span className="block text-sm text-muted first-letter:uppercase">
                      {m.date === dayKey(today) ? 'Aujourd’hui' : longDay(m.date, today)}
                    </span>
                    {m.note && <p className="break-words text-sm text-muted">{m.note}</p>}
                  </div>
                  {!closed && (
                    <button type="button" className={`${linkButton} shrink-0`} aria-label={`Corriger : ${amount}, ${day}`} onClick={() => setEditing(m)}>
                      Corriger
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {recent.length > SHOWN && (
            <button onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className={`${linkButton} mt-1`}>
              {showAll ? 'Voir moins' : `Voir les ${plural(recent.length, 'valeur')}`}
            </button>
          )}
        </>
      )}

      {asking && (
        <UnlikelyDialog tracking={tracking} value={parseSignedNumber(value)!} last={last} onKeep={add} onFix={() => setAsking(false)} />
      )}
      {editing && <MeasurementSheet measurement={editing} tracking={tracking} onRemove={() => void remove(editing.id)} onClose={() => setEditing(null)} />}
    </section>
  );
}

function MeasurementSheet({
  measurement,
  tracking,
  onRemove,
  onClose,
}: {
  measurement: Measurement;
  tracking: Quantitative;
  onRemove: () => void;
  onClose: () => void;
}) {
  const initial = String(measurement.value).replace('.', ',');
  const today = dayKey(useToday());
  const [value, setValue] = useState(initial);
  const [date, setDate] = useState(measurement.date);
  const [note, setNote] = useState(measurement.note ?? '');
  const [asking, setAsking] = useState(false);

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
    const next = parseSignedNumber(value)!;
    // Déjà enregistrée telle quelle : changer sa note ou son jour ne la remet pas en cause.
    if (next !== measurement.value && unlikelyReading(tracking, undefined, next)) setAsking(true);
    else await save();
  }
  async function save() {
    await updateMeasurement(measurement.id, { date, value: parseSignedNumber(value)!, note: note.trim() });
    confirmSaved('Valeur corrigée.');
    onClose();
  }

  const close = () => leave(onClose);

  return (
    <>
    <Sheet labelledBy="releve-titre" onClose={close}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(handleSave);
        }}
      >
        <h2 id="releve-titre" className="mb-5 text-xl titre text-ink">
          Corriger la valeur
        </h2>
        <div className="flex flex-col gap-5">
          <Field label="Valeur" htmlFor="releve-valeur" error={form.error('releve-valeur')}>
            <NumberInput
              {...form.field('releve-valeur')}
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              value={value}
              onChange={setValue}
              unit={tracking.unit}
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
        <div className="mt-6 border-t border-control pt-3">
          <button
            type="button"
            className={`${linkButton} !text-danger`}
            onClick={() => {
              onClose();
              onRemove();
            }}
          >
            <Icon name="trash" size={20} />
            Supprimer la valeur
          </button>
        </div>
      </form>
    </Sheet>
    {asking && (
      <UnlikelyDialog tracking={tracking} value={parseSignedNumber(value)!} last={undefined} onKeep={save} onFix={() => setAsking(false)} />
    )}
    </>
  );
}
