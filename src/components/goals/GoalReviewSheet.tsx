import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { GoalReview } from '../../db/types.ts';
import { addReview } from '../../hooks/useGoalReviews.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { confirmSaved } from '../../hooks/useNotice.ts';
import { useToday } from '../../hooks/useToday.ts';
import { leave, useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { dayKey } from '../../lib/frequency.ts';
import { Sheet } from '../ui/Sheet.tsx';
import { Field, SheetActions, inputClass } from '../ui/kit.tsx';

interface GoalReviewSheetProps {
  goalId: string;
  startDate: string;
  currentTargetDate: string;
  /** Où en est l'objectif : faire le point sans ces chiffres obligerait à s'en souvenir. */
  state: string;
  /** `null` : objectif clôturé, son échéance ne se change plus. */
  remaining: string | null;
  lastReview: GoalReview | undefined;
  onClose: () => void;
}

const longDate = (day: string) => format(parseISO(day), 'do MMMM yyyy', { locale: fr });

/**
 * Bottom sheet léger pour une révision périodique manuelle ("Faire le point") —
 * même style que `QuickEntrySheet.tsx`. Jamais de planification automatique :
 * c'est l'utilisateur qui déclenche chaque révision.
 */
export function GoalReviewSheet({
  goalId,
  startDate,
  currentTargetDate,
  state,
  remaining,
  lastReview,
  onClose,
}: GoalReviewSheetProps) {
  const [note, setNote] = useState('');
  const [adjustDate, setAdjustDate] = useState(false);
  const [newTargetDate, setNewTargetDate] = useState(currentTargetDate);

  useUnsavedGuard(note.trim() !== '' || (adjustDate && newTargetDate !== currentTargetDate));
  const close = () => leave(onClose);

  const today = dayKey(useToday());
  const earliest = startDate > today ? startDate : today;
  const form = useFormCheck({
    'point-note': !note.trim() && 'Écris quelques mots sur où tu en es.',
    'point-echeance':
      adjustDate &&
      (!newTargetDate
        ? 'Choisis une date.'
        : newTargetDate < earliest && `Choisis une date à partir du ${longDate(earliest)}.`),
  });

  async function save() {
    await addReview(goalId, note.trim(), adjustDate ? newTargetDate : undefined);
    confirmSaved('Point enregistré.');
    onClose();
  }

  return (
    <Sheet labelledBy="point-titre" onClose={close}>
      <h2 id="point-titre" className="mb-4 text-xl titre text-ink">
        Faire le point
      </h2>

      <div className="mb-4 rounded-card bg-surface px-4 py-3 text-base text-muted">
        <p className="font-semibold text-ink">{state}</p>
        <p>
          Échéance : {longDate(currentTargetDate)}{remaining && `, ${remaining}`}
        </p>
        {lastReview && (
          <p className="mt-2 border-t border-line pt-2 text-sm">
            Le {longDate(lastReview.date)}, tu notais : <span className="text-ink">{lastReview.note}</span>
          </p>
        )}
      </div>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(save);
        }}
      >
      <Field label="Où en es-tu ?" htmlFor="point-note" error={form.error('point-note')}>
        <textarea
          {...form.field('point-note')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ce qui marche, ce qui bloque…"
          rows={4}
          autoFocus
          className={`${inputClass} resize-none`}
        />
      </Field>

      {remaining !== null && <label className="mt-2 flex min-h-11 items-center gap-3 text-base text-ink">
        <input
          type="checkbox"
          checked={adjustDate}
          onChange={(e) => setAdjustDate(e.target.checked)}
          className="h-5 w-5 accent-ink"
        />
        Changer l’échéance
      </label>}
      {adjustDate && (
        <div className="mt-2">
          <Field label="Nouvelle échéance" htmlFor="point-echeance" error={form.error('point-echeance')}>
            <input
              {...form.field('point-echeance')}
              type="date"
              min={earliest}
              value={newTargetDate}
              onChange={(e) => setNewTargetDate(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
      )}

      <SheetActions label="Enregistrer" onCancel={close} />
      </form>
    </Sheet>
  );
}
