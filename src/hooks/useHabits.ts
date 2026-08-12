import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Habit } from '../db/types.ts';
import { awardGlobal } from './useBadges.ts';
import { addQuantityValue } from './useHabitLogs.ts';
import { computeElapsedValue, trackingOf } from '../lib/tracking.ts';
import { sortHabits } from '../lib/habitOrder.ts';

/**
 * Accès aux habitudes. Toute la persistance des habitudes passe par ici :
 * les composants n'appellent jamais `db` directement (cf. CLAUDE.md).
 */

export type HabitDraft = Omit<Habit, 'id' | 'createdAt' | 'archived' | 'activeTimerStartedAt'>;

/** Habitudes actives (non archivées), dans l'ordre manuel (`order`, cf.
 *  lib/habitOrder) avec repli sur la date de création. `archived` n'est pas
 *  indexable (booléen) → filtre côté JS, tri côté JS aussi. */
export function useActiveHabits(): Habit[] | undefined {
  return useLiveQuery(
    async () => sortHabits(await db.habits.filter((h) => !h.archived).toArray()),
    [],
  );
}

/** Persiste un ordre complet (glisser-déposer) : `order` = position dans `ids`.
 *  Le premier déplacement normalise les habitudes sans rang. */
export async function reorderHabits(ids: string[]): Promise<void> {
  await db.transaction('rw', db.habits, () =>
    Promise.all(ids.map((id, i) => db.habits.update(id, { order: i }))),
  );
}

/** Habitudes archivées. */
export function useArchivedHabits(): Habit[] | undefined {
  return useLiveQuery(
    () => db.habits.orderBy('createdAt').filter((h) => h.archived).toArray(),
    [],
  );
}

/** Toutes les habitudes (actives + archivées), pour résoudre les références
 *  d'historique (ex. fil d'activité). */
export function useAllHabits(): Habit[] | undefined {
  return useLiveQuery(() => db.habits.orderBy('createdAt').toArray(), []);
}

export async function createHabit(draft: HabitDraft): Promise<string> {
  const habit: Habit = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    archived: false,
    activeTimerStartedAt: null,
    ...draft,
  };
  await db.habits.add(habit);
  // Badges « globaux » (multi_habit) réévalués après tout changement d'habitudes.
  await awardGlobal();
  return habit.id;
}

export async function updateHabit(
  id: string,
  changes: Partial<HabitDraft>,
): Promise<void> {
  await db.habits.update(id, changes);
}

export async function archiveHabit(id: string): Promise<void> {
  await db.habits.update(id, { archived: true });
  await awardGlobal();
}

export async function unarchiveHabit(id: string): Promise<void> {
  await db.habits.update(id, { archived: false });
  await awardGlobal();
}

/**
 * Supprime définitivement une habitude — et ELLE SEULE.
 *
 * Ses check-ins et ses badges restent en base : les `EarnedBadge` sont
 * append-only (cf. CLAUDE.md), et effacer l'historique reviendrait à réécrire le
 * passé — le fil d'activité et les compteurs d'une année changeraient
 * rétroactivement parce qu'on a fait le ménage aujourd'hui.
 *
 * Les données ainsi orphelines sont ignorées partout où elles n'ont plus de sens
 * (le fil saute les logs sans habitude, les défis et badges affichent
 * « Habitude supprimée »), et restent incluses dans les sauvegardes.
 */
export async function deleteHabit(id: string): Promise<void> {
  await db.habits.delete(id);
  await awardGlobal();
}

/** Démarre un chronomètre pour une habitude `QUANTITY` en mode `timer`. */
export async function startTimer(habitId: string): Promise<void> {
  await db.habits.update(habitId, { activeTimerStartedAt: new Date().toISOString() });
}

/** Annule le chronomètre en cours sans enregistrer de valeur. */
export async function cancelTimer(habitId: string): Promise<void> {
  await db.habits.update(habitId, { activeTimerStartedAt: null });
}

/**
 * Arrête le chronomètre : calcule l'écoulé depuis `startTimer` dans l'unité de
 * l'habitude (minutes ou secondes, cf. lib/tracking), l'ajoute (cumul) au total
 * du jour, puis efface `activeTimerStartedAt`. No-op si aucun chronomètre
 * n'était en cours.
 */
export async function stopTimer(habitId: string, note?: string): Promise<void> {
  const habit = await db.habits.get(habitId);
  if (!habit?.activeTimerStartedAt) return;
  const tracking = trackingOf(habit);
  const unit = tracking.type === 'QUANTITY' ? tracking.unit : 'min';
  const elapsed = computeElapsedValue(unit, habit.activeTimerStartedAt, new Date());
  await db.habits.update(habitId, { activeTimerStartedAt: null });
  if (elapsed > 0) await addQuantityValue(habitId, new Date(), elapsed, note);
}
