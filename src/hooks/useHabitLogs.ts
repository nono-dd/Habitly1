import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { HabitLog } from '../db/types.ts';
import { dayKey } from '../lib/frequency.ts';
import { awardForHabit } from './useBadges.ts';

/**
 * Accès aux check-ins (HabitLog). Un log = un check-in d'une habitude pour un jour.
 * L'unicité (habitId, date) est garantie par l'index composé `[habitId+date]`.
 */

/** Tous les logs (réactif). À l'échelle perso, charger l'historique complet est
 *  trivial et permet de recalculer streaks, heatmap et stats côté client. */
export function useAllLogs(): HabitLog[] | undefined {
  return useLiveQuery(() => db.habitLogs.toArray(), []);
}

/** Regroupe une liste de logs en `habitId` → ensemble des jours validés. */
export function groupLogDates(logs: HabitLog[]): Map<string, Set<string>> {
  const byHabit = new Map<string, Set<string>>();
  for (const log of logs) {
    let set = byHabit.get(log.habitId);
    if (!set) {
      set = new Set();
      byHabit.set(log.habitId, set);
    }
    set.add(log.date);
  }
  return byHabit;
}

/**
 * Bascule le check-in d'une habitude pour un jour (validation/annulation en un tap).
 * Crée le log s'il n'existe pas, le supprime sinon. À la création, évalue les
 * badges « habitude » (append-only) dans la foulée.
 */
export async function toggleCheckin(habitId: string, date: Date): Promise<void> {
  const key = dayKey(date);
  const added = await db.transaction('rw', db.habitLogs, async () => {
    const existing = await db.habitLogs
      .where('[habitId+date]')
      .equals([habitId, key])
      .first();

    if (existing) {
      await db.habitLogs.delete(existing.id);
      return false;
    }
    await db.habitLogs.add({
      id: crypto.randomUUID(),
      habitId,
      date: key,
      createdAt: new Date().toISOString(),
    });
    return true;
  });

  // Les badges ne sont jamais retirés : on n'évalue qu'à la validation.
  if (added) await awardForHabit(habitId);
}
