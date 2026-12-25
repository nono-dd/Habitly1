import { Sheet } from './Sheet.tsx';
import { dangerButton, primaryButton, secondaryButton } from './kit.tsx';

interface ConfirmDialogProps {
  title: string;
  /** Conséquence concrète de l'action — c'est ce que l'utilisateur doit peser. */
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Action irréversible : bouton rouge. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Confirmation d'une action irréversible, en remplacement de `window.confirm`
 * (dialogue natif hors charte, et ignoré par certains navigateurs en PWA).
 *
 * Le focus va sur ANNULER à l'ouverture : un Entrée réflexe ne doit pas détruire.
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = 'Annuler',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Sheet
      role="alertdialog"
      labelledBy="confirm-titre"
      describedBy="confirm-message"
      onClose={onCancel}
    >
      <h2 id="confirm-titre" className="text-xl font-extrabold tracking-tight text-ink">
        {title}
      </h2>
      <p id="confirm-message" className="mt-2 text-base leading-relaxed text-muted">
        {message}
      </p>
      <div className="mt-6 flex gap-2">
        <button autoFocus onClick={onCancel} className={`${secondaryButton} flex-1`}>
          {cancelLabel}
        </button>
        <button
          onClick={onConfirm}
          className={`${destructive ? dangerButton : primaryButton} flex-1`}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
