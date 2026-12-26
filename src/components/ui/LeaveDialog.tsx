import { answerLeave, useLeaveAsked } from '../../hooks/useUnsavedGuard.ts';
import { ConfirmDialog } from './ConfirmDialog.tsx';

/** Demandé avant de quitter un formulaire modifié (cf. `useUnsavedGuard`). */
export function LeaveDialog() {
  if (!useLeaveAsked()) return null;
  return (
    <ConfirmDialog
      title="Quitter sans enregistrer ?"
      message="Ce que tu viens de saisir sera perdu."
      cancelLabel="Rester"
      confirmLabel="Quitter"
      destructive
      onConfirm={() => answerLeave(true)}
      onCancel={() => answerLeave(false)}
    />
  );
}
