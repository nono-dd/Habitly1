import { useLayoutEffect, useRef } from 'react';

/** Changer de vue sans changer d'écran ramène en haut, focus compris. */
export function useTopOnChange(view: unknown): void {
  const shown = useRef(view);
  useLayoutEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    const main = document.querySelector<HTMLElement>('#contenu-principal');
    if (!main) return;
    main.scrollTop = 0;
    if (!main.contains(document.activeElement)) main.focus({ preventScroll: true });
  }, [view]);
}
