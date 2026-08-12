import { useEffect, useRef } from 'react';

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
 * Accessibilité : `alertdialog` modal, focus posé sur ANNULER à l'ouverture
 * (l'option sûre — un Entrée réflexe ne doit pas détruire), Échap pour fermer,
 * tabulation piégée dans le dialogue, focus rendu à l'élément d'origine.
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
  const dialog = useRef<HTMLDivElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    cancelButton.current?.focus();
    return () => previous?.focus?.();
  }, []);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onCancel();
      return;
    }
    if (e.key !== 'Tab') return;
    // Piège à focus : deux boutons seulement, on boucle de l'un à l'autre.
    const focusables = dialog.current?.querySelectorAll<HTMLElement>('button');
    if (!focusables || focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 sm:items-center sm:p-8"
      onClick={onCancel}
    >
      <div
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-titre"
        aria-describedby="confirm-message"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-[420px] rounded-t-[24px] border-t border-line bg-frame p-5 pb-8 sm:max-w-[420px] sm:rounded-[24px] sm:border sm:pb-5 sm:shadow-[0_30px_80px_rgba(0,0,0,.6)]"
      >
        <h2 id="confirm-titre" className="font-display text-[19px] font-semibold tracking-tight text-ink">
          {title}
        </h2>
        <p id="confirm-message" className="mt-2 text-[13.5px] leading-relaxed text-muted">
          {message}
        </p>

        <div className="mt-5 flex gap-2.5">
          <button
            ref={cancelButton}
            onClick={onCancel}
            className="flex-1 rounded-xl border border-line py-2.5 text-sm font-medium text-ink hover:bg-surface"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 rounded-xl py-2.5 text-sm font-semibold text-frame ${
              destructive ? 'bg-[#E0709A]' : 'bg-accent'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
