import { useEffect } from 'react';
import { format } from 'date-fns';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { HabitLog } from '../db/types.ts';
import { dueReminders, duePrivateReminders, reminderKey, reminderWindowStart } from '../lib/reminders.ts';
import { createReminderDelivery } from '../lib/reminderDelivery.ts';
import { canNotify, showNotification } from '../lib/notify.ts';
import { useLogsSince } from './useHabitLogs.ts';
import { useDailyReminder } from './useDailyReminder.ts';
import { useToday } from './useToday.ts';

/**
 * Déclenchement des rappels par habitude (cf. lib/reminders pour la logique
 * pure). Vérification toutes les 30 s tant que l'app tourne : ouverte dans un
 * navigateur, ou restée près de l'horloge sous Windows (cf. lib/desktop).
 * Les clés « déjà notifié » sont persistées (localStorage) pour ne pas
 * re-notifier après un rechargement, et purgées des jours passés.
 */

const NOTIFIED_KEY = 'habit-tracker:notifiedReminders';
const delivery = createReminderDelivery(
  () => localStorage.getItem(NOTIFIED_KEY),
  value => localStorage.setItem(NOTIFIED_KEY, value),
);

export function useReminders(): void {
  const habits = useLiveQuery(() => db.habits.toArray(), []);
  // Ce hook est monté sur TOUS les écrans, et `useLiveQuery` rejoue sa requête à
  // chaque écriture : s'abonner à toute la table ferait relire l'historique
  // complet à chaque check-in. Le mois en cours suffit à `dueReminders`.
  const today = useToday();
  const since = reminderWindowStart(today);
  const logs = useLogsSince(since);
  // Section privée : lue telle que stockée, sans la clé (cf. `duePrivateReminders`).
  const privateHabits = useLiveQuery(
    () => db.privateHabits.filter((h) => h.reminder !== undefined).toArray(),
    [],
  );
  const privateLogs = useLiveQuery(
    () => db.privateHabitLogs.where('date').aboveOrEqual(since).toArray(),
    [since],
  );

  const [daily] = useDailyReminder();
  useEffect(() => {
    if (!daily.on) return;
    function check() {
      if (!canNotify()) return;
      const now = new Date();
      if (format(now, 'HH:mm') < daily.time) return;
      const key = reminderKey('quotidien', now);
      void delivery.deliver([key], now, () => showNotification('Hability', { body: 'Un moment pour noter ta journée ?', tag: key }));
    }
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [daily]);

  useEffect(() => {
    if (!habits || !logs || !privateHabits || !privateLogs) return;
    if (privateHabits.length === 0 && !habits.some((h) => h.reminderTime && !h.archived)) return;

    function check() {
      if (!canNotify()) return;
      const now = new Date();

      const kept = delivery.known(now);

      const logsByHabit = new Map<string, HabitLog[]>();
      for (const l of logs!) {
        const arr = logsByHabit.get(l.habitId);
        if (arr) arr.push(l);
        else logsByHabit.set(l.habitId, [l]);
      }

      const due = dueReminders(habits!, logsByHabit, now, kept);
      for (const habit of due) {
        const key = reminderKey(habit.id, now);
        // `tag` déduplique côté OS si deux onglets sont ouverts. Seule une
        // demande acceptée est mémorisée, sinon le prochain contrôle réessaie.
        void delivery.deliver([key], now, () => showNotification(habit.name, {
          body: 'C’est l’heure. Touche pour ouvrir l’app.',
          tag: key,
        }));
      }
      // Une seule notification, muette sur son origine : ni nom, ni nombre, ni
      // mention de la section — elle peut s'afficher devant n'importe qui.
      const duePrivate = duePrivateReminders(privateHabits!, privateLogs!, now, delivery.known(now)).map(
        (id) => reminderKey(id, now),
      );
      if (duePrivate.length > 0) {
        void delivery.deliver(duePrivate, now, () => showNotification('Rappel', { tag: duePrivate[0]! }));
      }
    }

    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [habits, logs, privateHabits, privateLogs]);
}
