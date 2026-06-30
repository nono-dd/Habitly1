import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Habit } from '../db/types.ts';
import { awardGlobal } from './useBadges.ts';

/**
 * Accès aux habitudes. Toute la persistance des habitudes passe par ici :
 * les composants n'appellent jamais `db` directement (cf. CLAUDE.md).
 */

export type HabitDraft = Omit<Habit, 'id' | 'createdAt' | 'archived'>;

/** Habitudes actives (non archivées), triées par date de création.
 *  `archived` n'est pas indexable (booléen) → on trie via l'index `createdAt`
 *  puis on filtre côté JS. */
export function useActiveHabits(): Habit[] | undefined {
  return useLiveQuery(
    () => db.habits.orderBy('createdAt').filter((h) => !h.archived).toArray(),
    [],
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
