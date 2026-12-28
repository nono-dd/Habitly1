import { useId, useState, type ReactNode } from 'react';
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
  confirmDisabled?: boolean;
  children?: ReactNode;
  onConfirm: () => void | Promise<void>;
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
  confirmDisabled = false,
  children,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const titleId = useId();
  const messageId = useId();
  async function confirm(){
    if(busy||confirmDisabled)return;
    setBusy(true);
    setError('');
    try{const pending=onConfirm();if(pending)await pending}catch{setError('Action impossible. Réessaie.')}finally{setBusy(false)}
  }
  return (
    <Sheet
      role="alertdialog"
      labelledBy={titleId}
      describedBy={messageId}
      onClose={()=>{if(!busy)onCancel()}}
    >
      <h2 id={titleId} className="titre text-xl leading-tight text-ink">
        {title}
      </h2>
      <p id={messageId} className="mt-2 break-words text-base leading-normal text-ink">
        {message}
      </p>
      {children}
      {error&&<p role="alert" className="mt-3 text-danger">{error}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button
          disabled={busy||confirmDisabled} onClick={()=>void confirm()}
          className={`${destructive ? dangerButton : primaryButton}`}
        >
          {busy?'En cours…':confirmLabel}
        </button>
        <button autoFocus disabled={busy} onClick={onCancel} className={`${secondaryButton}`}>
          {cancelLabel}
        </button>
      </div>
    </Sheet>
  );
}
