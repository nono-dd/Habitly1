import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { HabitLog } from '../db/types.ts';
import { dueReminders, reminderKey, pruneNotifiedKeys } from '../lib/reminders.ts';
import { dayKey } from '../lib/frequency.ts';
import { useLogsOn } from './useHabitLogs.ts';
import { useToday } from './useToday.ts';

/**
 * Déclenchement des rappels par habitude (cf. lib/reminders pour la logique
 * pure). Vérification toutes les 30 s tant que l'app est ouverte — sans
 * backend, aucune notification n'est possible appli fermée, et c'est assumé.
 * Les clés « déjà notifié » sont persistées (localStorage) pour ne pas
 * re-notifier après un rechargement, et purgées des jours passés.
 */

const NOTIFIED_KEY = 'habit-tracker:notifiedReminders';

/** À appeler depuis un geste utilisateur (activation d'un rappel dans le
 *  formulaire). Renvoie true si les notifications sont permises. */
export async function requestReminderPermission(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

/** Affiche une notification. Dans une PWA installée (Android notamment),
 *  `new Notification()` lève « Illegal constructor » : quand un service worker
 *  est enregistré (build de prod via vite-plugin-pwa), on passe par lui ;
 *  sinon (dev, desktop sans SW) le constructeur direct reste valable. */
async function showReminderNotification(title: string, options: NotificationOptions): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration) await registration.showNotification(title, options);
  else new Notification(title, options);
}

export function useReminders(): void {
  const habits = useLiveQuery(() => db.habits.toArray(), []);
  // Ce hook est monté sur TOUS les écrans, et `useLiveQuery` rejoue sa requête à
  // chaque écriture : s'abonner à toute la table ferait relire l'historique
  // complet à chaque check-in. `dueReminders` ne consulte que le log du jour.
  const today = useToday();
  const logs = useLogsOn(dayKey(today));

  useEffect(() => {
    if (!habits || !logs) return;
    if (!habits.some((h) => h.reminderTime && !h.archived)) return;

    function check() {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const now = new Date();

      const stored: string[] = JSON.parse(localStorage.getItem(NOTIFIED_KEY) ?? '[]');
      const kept = pruneNotifiedKeys(stored, now);

      const logsByHabit = new Map<string, HabitLog[]>();
      for (const l of logs!) {
        const arr = logsByHabit.get(l.habitId);
        if (arr) arr.push(l);
        else logsByHabit.set(l.habitId, [l]);
      }

      const due = dueReminders(habits!, logsByHabit, now, new Set(kept));
      for (const habit of due) {
        const key = reminderKey(habit.id, now);
        // `tag` déduplique côté OS si deux onglets sont ouverts. Fire-and-forget :
        // un échec d'affichage ne doit pas empêcher de marquer « notifié ».
        void showReminderNotification(habit.name, {
          body: 'C’est l’heure — un tap et c’est fait.',
          tag: key,
        }).catch(() => {});
        kept.push(key);
      }
      if (due.length > 0 || kept.length !== stored.length) {
        localStorage.setItem(NOTIFIED_KEY, JSON.stringify(kept));
      }
    }

    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [habits, logs]);
}
