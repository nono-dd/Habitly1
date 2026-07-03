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
  await db.measurements.add({
    id,
    goalId,
    date: dayKey(date),
    createdAt: new Date().toISOString(),
    value,
    ...(note !== undefined ? { note } : {}),
  });
  return id;
}
