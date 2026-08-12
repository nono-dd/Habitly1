import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * État d'attente d'une action secondaire (export, import, sauvegarde chiffrée…).
 *
 * À l'inverse du check-in — instantané, sans jalon d'attente (cf.
 * `useOptimisticCheckins`) — ces actions produisent un fichier ou remplacent des
 * données : elles peuvent durer, et l'utilisateur doit savoir qu'elles tournent
 * et pouvoir constater leur échec.
 *
 * `run` ignore les appels tant que l'action précédente n'est pas terminée : un
 * double clic n'exporte pas deux fichiers.
 */
export function useAsyncAction(): {
  busy: boolean;
  error: string | null;
  run: (action: () => Promise<unknown>) => void;
} {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  /** L'écran peut être quitté pendant l'action : plus rien à afficher ensuite. */
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback((action: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);

    void action()
      .catch((err: unknown) => {
        if (alive.current) setError(err instanceof Error ? err.message : 'Action impossible.');
      })
      .finally(() => {
        running.current = false;
        if (alive.current) setBusy(false);
      });
  }, []);

  return { busy, error, run };
}
