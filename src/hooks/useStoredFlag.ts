import { useSyncExternalStore } from 'react';
import { createStore, type Store } from '../lib/store.ts';

/**
 * Réglage oui / non gardé sur l'appareil, partagé par tous les écrans : l'accueil reste
 * ouvert derrière les réglages, il doit suivre aussitôt.
 */
function storedFlag(key: string, initial: boolean) {
  let store: Store<boolean> | undefined;
  const get = () => {
    const saved = localStorage.getItem(key);
    return (store ??= createStore(saved === null ? initial : saved === '1'));
  };
  return (): [boolean, (next: boolean) => void] => {
    const value = useSyncExternalStore(get().subscribe, get().get);
    return [
      value,
      (next) => {
        localStorage.setItem(key, next ? '1' : '0');
        get().set(next);
      },
    ];
  };
}

/** Accueil regroupé par matin, après-midi et soir. */
export const useMoments = storedFlag('habit-tracker:moments', false);

/** Raccourcis clavier. */
export const useShortcutsEnabled = storedFlag('habit-tracker:shortcuts', true);

/** Sons de l'application (fin de chronomètre). */
export const useSounds = storedFlag('habit-tracker:sounds', true);
export const soundsOn = () => localStorage.getItem('habit-tracker:sounds') !== '0';
