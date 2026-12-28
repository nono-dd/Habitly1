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

/** Protection contre la fermeture/recharge native, même pour les modales qui
 * possèdent déjà leur propre confirmation interne. Le navigateur décide du dialogue. */
export function useBeforeUnloadGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}

export function useUnsavedGuard(dirty: boolean): void {
  useBeforeUnloadGuard(dirty);
  useEffect(() => {
    if (!dirty) return;
    const form = {};
    unsaved.add(form);
    return () => {
      unsaved.delete(form);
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
