import { useSyncExternalStore } from 'react';
import { createStore } from '../lib/store.ts';

/** Où vont les habitudes faites, sur l'accueil. Sans choix : sous les autres, en petit. */
export type DonePlace = 'inPlace' | 'bottom' | 'hidden';

const KEY = 'habit-tracker:donePlace';
const read = (): DonePlace => {
  const saved = localStorage.getItem(KEY);
  return saved === 'inPlace' || saved === 'hidden' ? saved : 'bottom';
};

// Partagé : l'accueil reste ouvert derrière les réglages, il doit suivre aussitôt.
let place: ReturnType<typeof createStore<DonePlace>> | undefined;
const store = () => (place ??= createStore(read()));

export function useDonePlace(): [DonePlace, (next: DonePlace) => void] {
  const value = useSyncExternalStore(store().subscribe, store().get);
  return [
    value,
    (next) => {
      localStorage.setItem(KEY, next);
      store().set(next);
    },
  ];
}
