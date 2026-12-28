import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Measurement } from '../db/types.ts';
import { dayKey } from '../lib/frequency.ts';

/** Relevés ponctuels d'un objectif QUANTITATIVE — pas d'unicité par jour
 *  (contrairement à `habitLogs`), on peut relever plusieurs fois le même jour. */

export function useMeasurementsForGoal(goalId: string): Measurement[] | undefined {
  return useLiveQuery(
    () => db.measurements.where('goalId').equals(goalId).sortBy('date'),
    [goalId],
  );
}

/** Toutes les mesures, tous objectifs confondus — pour calculer la progression
 *  de chaque objectif dans une liste (cf. `useAllLogs` de `useHabitLogs.ts`). */
export function useAllMeasurements(): Measurement[] | undefined {
  return useLiveQuery(() => db.measurements.toArray(), []);
}

export async function addMeasurement(
  goalId: string,
  date: Date,
  value: number,
  note?: string,
): Promise<string> {
  const id = crypto.randomUUID();
  await db.transaction('rw',[db.goals,db.measurements],async()=>{
    if(!await db.goals.get(goalId))throw new Error('Objectif supprimé');
    await db.measurements.add({
    id,
    goalId,
    date: dayKey(date),
    createdAt: new Date().toISOString(),
    value,
    ...(note !== undefined ? { note } : {}),
  });
  });
  return id;
}

/** Corrige un relevé. `note` vide : la note s'en va. */
export async function updateMeasurement(
  id: string,
  { date, value, note }: { date: string; value: number; note: string },
): Promise<void> {
  await db.measurements.update(id, (m) => {
    m.date = date;
    m.value = value;
    if (note) m.note = note;
    else delete m.note;
  });
}

/** Rend le relevé retiré, pour pouvoir le remettre (cf. `restoreMeasurement`). */
export async function deleteMeasurement(id: string): Promise<Measurement | undefined> {
  return db.transaction('rw', db.measurements, async () => {
    const row = await db.measurements.get(id);
    await db.measurements.delete(id);
    return row;
  });
}

export async function restoreMeasurement(row: Measurement): Promise<void> {
  await db.transaction('rw',[db.goals,db.measurements],async()=>{
    if(!await db.goals.get(row.goalId))throw new Error('Objectif supprimé');
    await db.measurements.add(row);
  });
}
