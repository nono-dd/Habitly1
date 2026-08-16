import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import { stopTimer } from './useHabits.ts';
import { trackingOf, timerTargetMs, timerElapsedMs } from '../lib/tracking.ts';
import { playTimerDone } from '../lib/sound.ts';

/**
 * Arrêt automatique des chronomètres à l'objectif atteint, où que soit
 * l'utilisateur dans l'app (le panneau de saisie peut être fermé), avec un son
 * (cf. lib/sound — armé au clic « Démarrer »). Ne couvre que les habitudes
 * publiques : les privées sont chiffrées, ce hook ne peut pas les lire.
 */

/** Arrêts en cours : évite un double `stopTimer` (donc un double cumul de
 *  minutes) quand deux déclencheurs coexistent — ce hook ET le panneau de
 *  saisie ouvert (QuickEntrySheet). Même thread JS : le test-puis-pose est
 *  atomique tant qu'aucun `await` ne s'intercale. */
const stopping = new Set<string>();

/** Réserve l'arrêt d'un chrono ; false si quelqu'un s'en charge déjà. */
export function tryBeginTimerStop(id: string): boolean {
  if (stopping.has(id)) return false;
  stopping.add(id);
  return true;
}

export function endTimerStop(id: string): void {
  stopping.delete(id);
}

export function useTimerAutoStop(): void {
  const running = useLiveQuery(
    () => db.habits.filter((h) => h.activeTimerStartedAt !== null && !h.archived).toArray(),
    [],
  );

  useEffect(() => {
    if (!running || running.length === 0) return;

    function check() {
      const now = new Date();
      for (const habit of running!) {
        const tracking = trackingOf(habit);
        if (tracking.type !== 'QUANTITY' || tracking.inputMode !== 'timer') continue;
        if (!habit.activeTimerStartedAt) continue;
        // Total écoulé, banque des pauses COMPRISE : un chrono repris après
        // pause doit s'arrêter à l'objectif cumulé, pas rejouer la durée entière
        // depuis la reprise.
        if (timerElapsedMs(habit, now) < timerTargetMs(tracking)) continue;
        if (!tryBeginTimerStop(habit.id)) continue;

        void stopTimer(habit.id)
          .then(() => playTimerDone())
          .finally(() => endTimerStop(habit.id));
      }
    }

    check();
    const id = setInterval(check, 1_000);
    return () => clearInterval(id);
  }, [running]);
}
