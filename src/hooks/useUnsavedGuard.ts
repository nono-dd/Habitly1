import { useEffect, useSyncExternalStore } from 'react';
import { createStore } from '../lib/store.ts';

/**
 * Empêche de perdre une saisie en quittant un formulaire MODIFIÉ. Le formulaire se
 * déclare, et tout ce qui le ferait disparaître (retour, navigation, « Annuler »)
 * passe par `leave` : sans rien à perdre, on part ; sinon `LeaveDialog` demande.
 */
const unsaved = new Set<object>();
/** Ce qu'il reste à faire si l'on confirme le départ. */
const waiting = createStore<(() => void) | null>(null);

export function useUnsavedGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const form = {};
    unsaved.add(form);
    // Onglet fermé ou page rechargée : seul le navigateur peut alors demander.
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      unsaved.delete(form);
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty]);
}

export function leave(proceed: () => void): void {
  if (unsaved.size === 0) proceed();
  else waiting.set(proceed);
}

export function answerLeave(quit: boolean): void {
  const proceed = waiting.get();
  waiting.set(null);
  if (quit) proceed?.();
}

export const useLeaveAsked = (): boolean =>
  useSyncExternalStore(waiting.subscribe, waiting.get) !== null;
