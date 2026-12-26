import { createPortal } from 'react-dom';
import { useEffect, useRef, type ReactNode } from 'react';
import { useBackLayer } from '../../hooks/useBackButton.ts';
import { useClosingEffect } from '../../hooks/useClosingEffect.ts';

interface SheetProps {
  /** `id` de l'élément qui nomme la feuille. */
  labelledBy: string;
  describedBy?: string;
  /** `alertdialog` : confirmation qui interrompt. */
  role?: 'dialog' | 'alertdialog';
  onClose: () => void;
  children: ReactNode;
}

const FOCUSABLE = 'button:not(:disabled), input, select, textarea';

/**
 * Feuille remontante (téléphone) ou dialogue centré (≥ sm).
 *
 * Échap, un toucher à côté et le retour du téléphone la ferment, elle, avant de quitter
 * l'écran.
 *
 * Accessibilité : modale nommée, tabulation bouclée à l'intérieur,
 * focus rendu à l'élément d'origine. Le focus initial va à l'élément qui l'a
 * demandé (`autoFocus`), sinon à la feuille elle-même.
 */
export function Sheet({ labelledBy, describedBy, role = 'dialog', onClose, children }: SheetProps) {
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Lu pendant le PREMIER rendu : `autoFocus` déplace le focus avant tout effet.
  const opener = useRef(document.activeElement as HTMLElement | null);

  useBackLayer(onClose);
  useClosingEffect(overlay);

  useEffect(() => {
    const previous = opener.current;
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    return () => previous?.focus?.();
  }, []);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!items || items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  // Hors de l'écran courant : son animation d'entrée (transform) y emprisonnerait
  // `fixed`, et la feuille s'arrêterait au-dessus de la barre de navigation.
  return createPortal(
    <div
      ref={overlay}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-8"
      onClick={onClose}
    >
      <div
        ref={panel}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="scrollarea max-h-[92dvh] w-full max-w-[480px] animate-sheet overflow-y-auto rounded-t-sheet bg-frame p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lift outline-none sm:rounded-sheet"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
