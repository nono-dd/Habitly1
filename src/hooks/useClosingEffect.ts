import { useLayoutEffect, type RefObject } from 'react';

/** Un peu plus brève que l'ouverture (`--animate-sheet`) : on part. */
const CLOSING_MS = 180;
const EASING = 'cubic-bezier(0.2, 0, 0, 1)';

/**
 * Fait descendre une feuille quand elle se ferme, au lieu de la couper net.
 *
 * L'app, elle, n'attend pas : la feuille est déjà fermée (focus rendu, bouton retour
 * à jour) et seule son image s'efface. Chaque façon de la fermer — Enregistrer, Échap,
 * retour du téléphone — y gagne donc sans avoir à le savoir.
 *
 * @param overlay le voile, dont le premier enfant est la feuille.
 */
export function useClosingEffect(overlay: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const image = overlay.current;
    const panel = image?.firstElementChild as HTMLElement | null | undefined;
    if (!image || !panel) return;
    return () => {
      const scrollTop = panel.scrollTop;
      // Après le retrait par React. Encore en place : ce n'était pas une fermeture
      // (le mode strict rejoue les effets).
      queueMicrotask(() => {
        if (image.isConnected || !image.animate) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        image.inert = true;
        image.setAttribute('aria-hidden', 'true');
        // Sous une feuille qui s'ouvrirait dans la foulée.
        image.style.zIndex = '49';
        panel.style.animation = 'none';
        document.body.append(image);
        panel.scrollTop = scrollTop;
        const timing = { duration: CLOSING_MS, easing: EASING, fill: 'forwards' } as const;
        panel.animate([{ transform: 'none' }, { transform: 'translateY(24px)' }], timing);
        image.animate([{ opacity: 1 }, { opacity: 0 }], timing).onfinish = () => image.remove();
      });
    };
  }, [overlay]);
}
