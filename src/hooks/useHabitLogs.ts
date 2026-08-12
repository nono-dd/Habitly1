import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { HabitLog } from '../db/types.ts';
import { dayKey } from '../lib/frequency.ts';
import { awardForHabit } from './useBadges.ts';

/**
 * Accès aux check-ins (HabitLog). Un log = un check-in d'une habitude pour un jour.
 * L'unicité (habitId, date) est garantie par l'index composé `[habitId+date]`.
 */

/** Tous les logs (réactif). Nécessaire partout où l'historique complet fait
 *  sens : meilleure série, total de complétions, export, fil d'activité. */
export function useAllLogs(): HabitLog[] | undefined {
  return useLiveQuery(() => db.habitLogs.toArray(), []);
}

/**
 * Logs d'un seul jour (`yyyy-MM-dd`), via l'index `date`.
 *
 * `useLiveQuery` REJOUE sa requête à chaque écriture : un abonnement à toute la
 * table fait donc relire l'historique entier à chaque check-in. Mesuré sur cette
 * base : 14 ms pour 1 000 logs, 74 ms pour 5 000, 372 ms pour 20 000. Tout ce
 * qui n'a besoin que du jour courant doit passer par ici, pour que ce coût ne
 * grandisse pas avec les années.
 */
export function useLogsOn(date: string): HabitLog[] | undefined {
  return useLiveQuery(() => db.habitLogs.where('date').equals(date).toArray(), [date]);
}

/** Regroupe une liste de logs en `habitId` → (`date` → log). */
export function groupLogDates(logs: HabitLog[]): Map<string, Map<string, HabitLog>> {
  const byHabit = new Map<string, Map<string, HabitLog>>();
  for (const log of logs) {
    let byDate = byHabit.get(log.habitId);
    if (!byDate) {
      byDate = new Map();
      byHabit.set(log.habitId, byDate);
    }
    byDate.set(log.date, log);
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

/**
 * Ajoute une valeur au total du jour pour une habitude `QUANTITY` (cumul, pas
 * remplacement — cf. CLAUDE.md). Crée le log du jour s'il n'existe pas encore.
 * Une note fournie remplace la précédente (une seule note par jour, la plus
 * récente fait foi). Réévalue les badges dans la foulée (peut faire franchir
 * l'objectif du jour).
 */
export async function addQuantityValue(
  habitId: string,
  date: Date,
  amount: number,
  note?: string,
): Promise<void> {
  const key = dayKey(date);
  await db.transaction('rw', db.habitLogs, async () => {
    const existing = await db.habitLogs.where('[habitId+date]').equals([habitId, key]).first();
    const nextValue = (existing?.value ?? 0) + amount;
    if (existing) {
      await db.habitLogs.update(existing.id, {
        value: nextValue,
        createdAt: new Date().toISOString(),
        ...(note !== undefined ? { note } : {}),
      });
    } else {
      await db.habitLogs.add({
        id: crypto.randomUUID(),
        habitId,
        date: key,
        createdAt: new Date().toISOString(),
        value: nextValue,
        ...(note !== undefined ? { note } : {}),
      });
    }
  });
  await awardForHabit(habitId);
}

/**
 * Ajoute/édite la note du jour sans toucher à `value`. No-op si aucun log
 * n'existe encore pour ce jour (on n'attache pas de note à un check-in qui n'a
 * pas eu lieu).
 */
export async function setNote(habitId: string, date: Date, note: string): Promise<void> {
  const key = dayKey(date);
  const existing = await db.habitLogs.where('[habitId+date]').equals([habitId, key]).first();
  if (!existing) return;
  await db.habitLogs.update(existing.id, { note });
}
