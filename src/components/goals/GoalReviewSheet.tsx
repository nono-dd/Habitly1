import { useState } from 'react';
import { addReview } from '../../hooks/useGoalReviews.ts';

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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-8"
      onClick={onClose}
    >
      {/* Feuille remontante en plein écran, dialogue centré dès que le cadre flotte. */}
      <div
        className="w-full max-w-[420px] rounded-t-[24px] border-t border-line bg-frame p-5 pb-8 sm:max-w-[460px] sm:rounded-[24px] sm:border sm:pb-6 sm:shadow-[0_30px_80px_rgba(0,0,0,.6)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line sm:hidden" />

        <div className="mb-4 text-base font-medium text-ink">Faire le point</div>

        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Où en es-tu ? Qu'est-ce qui marche, qu'est-ce qui bloque…"
          rows={4}
          autoFocus
          className="mb-3.5 w-full resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
        />

        <label className="mb-3.5 flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={adjustDate} onChange={(e) => setAdjustDate(e.target.checked)} />
          Ajuster la date cible
        </label>
        {adjustDate && (
          <input
            type="date"
            value={newTargetDate}
            onChange={(e) => setNewTargetDate(e.target.value)}
            className="mb-3.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent"
          />
        )}

        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-line py-2.5 text-sm font-medium text-muted">
            Annuler
          </button>
          <button
            onClick={() => void handleSubmit()}
            disabled={!note.trim()}
            className="flex-1 rounded-xl bg-accent py-2.5 text-sm font-medium text-frame disabled:opacity-40"
          >
            Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}
