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

/** Entrée valide le formulaire depuis n'importe quel champ d'une seule ligne. */
export function onEnterInField(submit: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !(e.target instanceof HTMLInputElement)) return;
    e.preventDefault();
    submit();
  };
}

/**
 * Mène au champ à compléter. Le navigateur juge visible un champ caché derrière la
 * barre du bas (elle flotte sur le contenu) : on le centre donc nous-mêmes.
 */
export function focusField(id: string): void {
  const field = document.getElementById(id);
  field?.focus({ preventScroll: true });
  field?.scrollIntoView?.({ block: 'center' });
}
