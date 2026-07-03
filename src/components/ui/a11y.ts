import type { KeyboardEvent } from 'react';

/**
 * Gestionnaire clavier pour les éléments `role="button"` non natifs (ex. une carte
 * `<div>` entièrement cliquable). Active sur Entrée ET Espace, comme un vrai
 * `<button>` — `preventDefault` sur Espace pour éviter le scroll de page.
 */
export function onActivateKey(onActivate: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActivate();
    }
  };
}
