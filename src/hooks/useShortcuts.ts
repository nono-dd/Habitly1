import { useEffect, useRef } from 'react';
import { undoLast } from './useUndo.ts';

/** Dans un champ, une lettre s'écrit et Ctrl+Z défait la frappe. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Raccourcis clavier. Une touche seule peut partir par accident (dictée, aides
 * techniques) : ils se coupent dans les réglages, comme le demande WCAG 2.1.4.
 *
 * @param onTab rang de l'onglet, à partir de 0.
 */
export function useShortcuts(
  enabled: boolean,
  actions: { onCreate: () => void; onTab: (index: number) => void },
): void {
  const latest = useRef(actions);
  latest.current = actions;

  useEffect(() => {
    if (!enabled) return;
    function handle(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || isTyping(e.target)) return;
      // Une feuille ou une question est ouverte : on y répond d'abord.
      if (document.querySelector('[aria-modal="true"], [role="alertdialog"]')) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && key === 'z') {
        if (undoLast()) e.preventDefault();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Par position : sur un clavier français, les chiffres demandent Maj.
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code);
      if (digit) latest.current.onTab(Number(digit[1]) - 1);
      else if (key === 'n') latest.current.onCreate();
      else return;
      // Sans cela, « n » s'écrirait dans le champ du formulaire qui s'ouvre.
      e.preventDefault();
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [enabled]);
}
