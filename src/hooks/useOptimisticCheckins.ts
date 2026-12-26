import { useCallback, useEffect, useRef, useState } from 'react';
import type { HabitLog } from '../db/types.ts';
import { toggleCheckin } from './useHabitLogs.ts';
import { dayKey } from '../lib/frequency.ts';
import { hasProgress } from '../lib/tracking.ts';
import { pendingKey, NO_PENDING, type PendingCheckins } from '../lib/optimisticCheckins.ts';

/**
 * Check-in optimiste : l'écran reflète le tap immédiatement, l'écriture suit.
 *
 * Pourquoi ne pas simplement attendre la base ? Le re-render passe par
 * `useLiveQuery`, qui RELIT tout l'historique après chaque écriture : le temps
 * que la transaction commite puis que la relecture revienne, la pastille reste
 * visiblement en retard sur le doigt.
 *
 * La règle de levée est « la base a rattrapé », pas « l'écriture a répondu » :
 * la promesse d'écriture se résout AVANT que `useLiveQuery` n'ait resservi ses
 * données, donc lever l'attente à ce moment-là ferait revenir l'ancien état le
 * temps d'une frame. Le voile ne tombe donc que lorsque `logs` confirme l'état
 * visé (cf. l'effet de réconciliation ci-dessous).
 *
 * Réservé aux habitudes `BOOLEAN` (cf. `applyPendingCheckins`).
 */
export function useOptimisticCheckins(logs: HabitLog[] | undefined): {
  pending: PendingCheckins;
  /** Message d'échec à afficher, `null` si tout va bien. */
  error: string | null;
  dismissError: () => void;
  /** `done` = état visé après le tap. */
  toggle: (habitId: string, date: Date, done: boolean) => void;
} {
  const [pending, setPending] = useState<PendingCheckins>(NO_PENDING);
  const [error, setError] = useState<string | null>(null);
  /** Écritures encore en vol par clé (un double tap en enchaîne deux). */
  const inflight = useRef(new Map<string, number>());

  const drop = useCallback((key: string) => {
    setPending((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Map(prev);
      next.delete(key);
      return next.size > 0 ? next : NO_PENDING;
    });
  }, []);

  const toggle = useCallback(
    (habitId: string, date: Date, done: boolean) => {
      const day = dayKey(date);
      const key = pendingKey(habitId, day);
      inflight.current.set(key, (inflight.current.get(key) ?? 0) + 1);
      setPending((prev) => new Map(prev).set(key, { habitId, date: day, done }));
      setError(null);

      /* Petite secousse à la VALIDATION seulement, pas à l'annulation : c'est le
         geste que l'app récompense, et une vibration sur un décochage
         ressemblerait à une erreur. Même durée que l'appui long du
         glisser-déposer (cf. useDragReorder), pour que l'app ait un seul
         vocabulaire haptique. Ignoré silencieusement là où l'API n'existe pas
         (iOS Safari, écrans de bureau). */
      if (done) navigator.vibrate?.(20);

      void toggleCheckin(habitId, date)
        .catch(() => {
          // Écriture refusée (quota, base fermée…) : on annule l'affichage
          // optimiste plutôt que de mentir sur l'état enregistré.
          setError('Le check-in n’a pas pu être enregistré. Réessaie.');
          drop(key);
        })
        .finally(() => {
          const left = (inflight.current.get(key) ?? 1) - 1;
          if (left > 0) inflight.current.set(key, left);
          else inflight.current.delete(key);
        });
    },
    [drop],
  );

  // Réconciliation : dès que la base porte l'état visé, l'attente n'a plus lieu
  // d'être. Les clés dont une écriture est encore en vol sont laissées en place.
  useEffect(() => {
    if (logs === undefined || pending.size === 0) return;
    const inDb = new Set(logs.filter(hasProgress).map((l) => pendingKey(l.habitId, l.date)));
    setPending((prev) => {
      const next = new Map(prev);
      for (const [key, p] of prev) {
        if (inflight.current.has(key)) continue;
        if (inDb.has(key) === p.done) next.delete(key);
      }
      if (next.size === prev.size) return prev;
      return next.size > 0 ? next : NO_PENDING;
    });
  }, [logs, pending]);

  // Écran mis de côté : la base fera foi au retour, un tap ancien n'a plus à la masquer.
  useEffect(() => () => setPending(NO_PENDING), []);

  const dismissError = useCallback(() => setError(null), []);

  return { pending, error, dismissError, toggle };
}
