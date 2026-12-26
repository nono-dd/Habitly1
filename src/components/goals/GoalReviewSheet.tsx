import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { GoalReview } from '../../db/types.ts';
import { addReview } from '../../hooks/useGoalReviews.ts';
import { leave, useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { Sheet } from '../ui/Sheet.tsx';
import { inputClass, primaryButton, secondaryButton } from '../ui/kit.tsx';

interface GoalReviewSheetProps {
  goalId: string;
  currentTargetDate: string;
  /** Où en est l'objectif : faire le point sans ces chiffres obligerait à s'en souvenir. */
  state: string;
  remaining: string;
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

  async function handleSubmit() {
    if (!note.trim()) return;
    await addReview(goalId, note.trim(), adjustDate ? newTargetDate : undefined);
    onClose();
  }

  return (
    <Sheet labelledBy="point-titre" onClose={close}>
      <h2 id="point-titre" className="mb-4 text-xl font-extrabold tracking-tight text-ink">
        Faire le point
      </h2>

      <div className="mb-4 rounded-card bg-surface px-4 py-3 text-base text-muted">
        <p className="font-semibold text-ink">{state}</p>
        <p>
          Échéance : {longDate(currentTargetDate)}, {remaining}
        </p>
        {lastReview && (
          <p className="mt-2 border-t border-line pt-2 text-sm">
            Le {longDate(lastReview.date)}, tu notais : <span className="text-ink">{lastReview.note}</span>
          </p>
        )}
      </div>

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        aria-label="Ton point"
        placeholder="Où en es-tu ? Qu'est-ce qui marche, qu'est-ce qui bloque…"
        rows={4}
        autoFocus
        className={`${inputClass} resize-none`}
      />

      <label className="mt-2 flex min-h-11 items-center gap-3 text-base text-ink">
        <input
          type="checkbox"
          checked={adjustDate}
          onChange={(e) => setAdjustDate(e.target.checked)}
          className="h-5 w-5 accent-ink"
        />
        Ajuster la date cible
      </label>
      {adjustDate && (
        <input
          type="date"
          aria-label="Nouvelle date cible"
          value={newTargetDate}
          onChange={(e) => setNewTargetDate(e.target.value)}
          className={`${inputClass} mt-1`}
        />
      )}

      <div className="mt-5 flex gap-2">
        <button onClick={close} className={`${secondaryButton} flex-1`}>
          Annuler
        </button>
        <button
          onClick={() => void handleSubmit()}
          disabled={!note.trim()}
          className={`${primaryButton} flex-1`}
        >
          Enregistrer
        </button>
      </div>
    </Sheet>
  );
}
