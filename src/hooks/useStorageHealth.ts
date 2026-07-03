import { useEffect, useState } from 'react';

/**
 * Stockage persistant : sans lui, le navigateur a le droit de purger IndexedDB
 * sous pression de stockage — fatal ici puisque toutes les données vivent côté
 * client (cf. CLAUDE.md, pas de backend). La demande est idempotente et
 * silencieuse (pas de prompt sur Chrome/Android pour une PWA installée).
 * `null` = API absente ou réponse indisponible (vieux navigateur, iOS…).
 */
export async function requestPersistentStorage(): Promise<boolean | null> {
  if (!navigator.storage?.persist) return null;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

/** Statut du stockage pour l'affichage dans les Réglages. `null` tant que la
 *  réponse n'est pas arrivée, ou si l'API n'existe pas. */
export function useStoragePersisted(): boolean | null {
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    void requestPersistentStorage().then((v) => {
      if (!cancelled) setPersisted(v);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return persisted;
}
