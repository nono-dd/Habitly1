import { useState } from 'react';
import { addReview } from '../../hooks/useGoalReviews.ts';
import { Sheet } from '../ui/Sheet.tsx';
import { inputClass, primaryButton, secondaryButton } from '../ui/kit.tsx';

interface GoalReviewSheetProps {
  goalId: string;
  currentTargetDate: string;
  onClose: () => void;
}

/**
 * Bottom sheet léger pour une révision périodique manuelle ("Faire le point") —
 * même style que `QuickEntrySheet.tsx`. Jamais de planification automatique :
 * c'est l'utilisateur qui déclenche chaque révision.
 */
export function GoalReviewSheet({ goalId, currentTargetDate, onClose }: GoalReviewSheetProps) {
  const [note, setNote] = useState('');
  const [adjustDate, setAdjustDate] = useState(false);
  const [newTargetDate, setNewTargetDate] = useState(currentTargetDate);

  async function handleSubmit() {
    if (!note.trim()) return;
    await addReview(goalId, note.trim(), adjustDate ? newTargetDate : undefined);
    onClose();
  }

  return (
    <Sheet labelledBy="point-titre" onClose={onClose}>
      <h2 id="point-titre" className="mb-4 text-xl font-extrabold tracking-tight text-ink">
        Faire le point
      </h2>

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
        <button onClick={onClose} className={`${secondaryButton} flex-1`}>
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
