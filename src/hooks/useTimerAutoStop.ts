import { useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Habit } from '../db/types.ts';
import { stopTimer } from './useHabits.ts';
import { confirmSaved, dismissNotice, showNotice, type Notice } from './useNotice.ts';
import { trackingOf, timerTargetMs, timerElapsedMs } from '../lib/tracking.ts';
import { soundsOn } from './useStoredFlag.ts';
import { playTimerDone } from '../lib/sound.ts';

/**
 * Arrêt automatique des chronomètres à l'objectif atteint, où que soit
 * l'utilisateur dans l'app (le panneau de saisie peut être fermé), avec un son
 * (cf. lib/sound — armé au clic « Démarrer »). Ne couvre que les habitudes
 * publiques : les privées sont chiffrées, ce hook ne peut pas les lire.
 */

/** Arrêts en cours : ce hook ET le panneau de saisie ouvert (QuickEntrySheet)
 *  peuvent vouloir arrêter le même chrono. Le second attend le résultat du
 *  premier, au lieu d'écrire à son tour ou de croire à une réussite. */
const stopping = new Map<string, Promise<void>>();

/** Arrête un chrono arrivé à l'objectif ; ne sonne qu'une fois le temps enregistré. */
export function finishTimer(id: string, stop: () => Promise<void>): Promise<void> {
  const current = stopping.get(id);
  if (current) return current;
  const attempt = stop()
    .then(() => { if (soundsOn()) playTimerDone(); })
    .finally(() => stopping.delete(id));
  stopping.set(id, attempt);
  return attempt;
}

/** Après un échec : assez long pour ne pas harceler une base en panne. */
const RETRY_MS = 30_000;

export function useTimerAutoStop(): void {
  const running = useLiveQuery(
    () => db.habits.filter((h) => h.activeTimerStartedAt !== null && !h.archived).toArray(),
    [],
  );
  /** Arrêts refusés : la session reste en base, on réessaie plus tard. */
  const failures = useRef(new Map<string, { notice: Notice; retryAt: number }>());

  useEffect(() => {
    if (!running) return;

    // Arrêté, mis en pause ou annulé entre-temps : l'alerte n'a plus d'objet.
    for (const [id, { notice }] of failures.current) {
      if (running.some((h) => h.id === id)) continue;
      failures.current.delete(id);
      dismissNotice(notice);
    }
    if (running.length === 0) return;

    async function finish(habit: Habit) {
      const failed = failures.current.get(habit.id);
      try {
        await finishTimer(habit.id, () => stopTimer(habit.id));
        failures.current.delete(habit.id);
        if (failed) {
          dismissNotice(failed.notice);
          confirmSaved(`Temps de « ${habit.name} » enregistré.`);
        }
      } catch (error) {
        console.error('Arrêt du chronomètre non enregistré :', error);
        const notice: Notice = {
          message: `Le temps de « ${habit.name} » n’a pas pu être enregistré. La session est conservée.`,
          error: true,
          action: {
            label: 'Réessayer',
            description: `Réessayer d’enregistrer le temps de « ${habit.name} »`,
            run: () => finish(habit),
          },
        };
        failures.current.set(habit.id, { notice, retryAt: Date.now() + RETRY_MS });
        showNotice(notice);
      }
    }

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
        if (stopping.has(habit.id)) continue;
        if (now.getTime() < (failures.current.get(habit.id)?.retryAt ?? 0)) continue;

        void finish(habit);
      }
    }

    check();
    const id = setInterval(check, 1_000);
    return () => clearInterval(id);
  }, [running]);
}
