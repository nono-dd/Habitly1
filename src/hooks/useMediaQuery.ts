import { useCallback, useSyncExternalStore } from 'react';

/** Bascule tablette (`md` de Tailwind) : en dessous, l'app est une app de téléphone. */
export const WIDE = '(min-width: 48rem)';

/** Ordinateur (`xl` de Tailwind) : une année entière tient à l'écran. */
export const DESKTOP = '(min-width: 80rem)';

/**
 * Suit une media query. À réserver aux écrans dont la STRUCTURE change avec la
 * taille (l'accueil passe d'une liste à un tableau) : pour tout le reste, une
 * classe `md:`/`xl:` suffit et ne coûte aucun rendu.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    [query],
  );
  // jsdom n'a pas `matchMedia` : les tests unitaires voient la version téléphone.
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? false);
}
