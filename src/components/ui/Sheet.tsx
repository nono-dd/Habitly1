import { createPortal } from 'react-dom';
import { useEffect, useRef, type ReactNode } from 'react';
import { useBackLayer } from '../../hooks/useBackButton.ts';
import { useClosingEffect } from '../../hooks/useClosingEffect.ts';
import { activateModal, topModal } from './modalIsolation.ts';

interface SheetProps {
  /** `id` de l'élément qui nomme la feuille. */
  labelledBy: string;
  describedBy?: string;
  /** `alertdialog` : confirmation qui interrompt. */
  role?: 'dialog' | 'alertdialog';
  onClose: () => void;
  /** `menu` : petite liste sous l'initiale, en haut à droite. `focus` : au centre de l'écran,
   *  l'app floutée derrière. */
  look?: 'air' | 'blanche' | 'menu' | 'focus';
  children: ReactNode;
}

const FOCUSABLE = 'button, input:not([type="hidden"]), select, textarea, a[href], summary, [tabindex], [contenteditable="true"]';

function tabbableItems(panel: HTMLElement): HTMLElement[] {
  return [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => {
    if (item.tabIndex < 0 || item.matches(':disabled') || item.closest('[hidden], [inert]')) return false;
    // Les champs d'une note repliée, les éléments cachés par CSS et les entrées
    // désactivées ne sont pas des bornes du piège à focus.
    if (typeof item.checkVisibility === 'function' && !item.checkVisibility({ visibilityProperty: true })) return false;
    for (let parent = item.parentElement; parent && parent !== panel; parent = parent.parentElement) {
      if (parent.tagName === 'DETAILS' && !parent.hasAttribute('open') && !parent.querySelector(':scope > summary')?.contains(item)) return false;
      if (getComputedStyle(parent).display === 'none') return false;
    }
    const style = getComputedStyle(item);
    return style.display !== 'none' && style.visibility !== 'hidden';
  });
}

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
export function Sheet({ labelledBy, describedBy, role = 'dialog', onClose, look = 'air', children }: SheetProps) {
  const overlay = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // Lu pendant le PREMIER rendu : `autoFocus` déplace le focus avant tout effet.
  const opener = useRef(document.activeElement as HTMLElement | null);

  useBackLayer(onClose);
  useClosingEffect(overlay);

  useEffect(() => {
    const layer = overlay.current;
    const sheet = panel.current;
    if (!layer || !sheet) return;
    const deactivate = activateModal(layer);
    const previous = opener.current;
    if (!sheet.contains(document.activeElement)) sheet.focus();
    return () => {
      const wasTop = topModal() === layer;
      const restore = document.activeElement === document.body || sheet.contains(document.activeElement);
      deactivate();
      if (wasTop && restore) {
        if (previous?.isConnected && !previous.closest('[inert]') && !previous.matches(':disabled')) previous.focus({ preventScroll: true });
        else (topModal()?.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]') ?? document.querySelector<HTMLElement>('main[tabindex]'))?.focus({ preventScroll: true });
      }
    };
  }, []);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (topModal() !== overlay.current) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    e.stopPropagation();
    const items = panel.current ? tabbableItems(panel.current) : [];
    if (items.length === 0) {
      e.preventDefault();
      panel.current?.focus();
      return;
    }
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || active === panel.current)) {
      e.preventDefault();
      first.focus();
    }
  }

  // Hors de l'écran courant : son animation d'entrée (transform) y emprisonnerait
  // `fixed`, et la feuille s'arrêterait au-dessus de la barre de navigation.
  return createPortal(
    <div
      ref={overlay}
      className={`fixed inset-0 z-50 flex ${look === 'focus' ? 'bg-brand-night/40 backdrop-blur-md' : 'bg-brand-night/50'} ${look === 'focus' ? 'items-center justify-center p-4' : look === 'menu' ? 'items-start justify-end px-5 pt-[calc(5.4rem+env(safe-area-inset-top))] md:pr-[4%]' : 'items-end justify-center sm:items-center sm:p-8'}`}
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
        className={`scrollarea overflow-y-auto shadow-lift outline-none ${
          look === 'menu'
            ? 'max-h-[70dvh] w-[284px] max-w-full animate-pop rounded-card bg-surface p-2'
            : look === 'focus'
              ? 'max-h-full w-full max-w-[400px] animate-pop rounded-sheet bg-surface p-5'
            : `max-h-[92dvh] w-full max-w-[480px] animate-sheet rounded-t-sheet px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:rounded-sheet ${look === 'blanche' ? 'bg-surface' : 'bg-frame'}`
        }`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
