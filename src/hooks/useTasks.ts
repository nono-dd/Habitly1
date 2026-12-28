import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Task } from '../db/types.ts';
import { validTask } from '../lib/tasks.ts';

export function useTasks() {
  return useLiveQuery(() => db.tasks.toArray(), []);
}
export async function saveTask(name: string, date: string | null, note: string, id?: string) {
  return db.transaction('rw', db.tasks, async () => {
    const old = id ? await db.tasks.get(id) : undefined;
    if (id && !old) throw new Error('Tâche introuvable.');
    const task: Task = {
      id: id ?? crypto.randomUUID(),
      createdAt: old?.createdAt ?? new Date().toISOString(),
      name: name.trim(),
      date,
      note: note.trim(),
      completedOn: old?.completedOn ?? null,
    };
    if (!validTask(task)) throw new Error('Vérifie le nom et la date.');
    return db.tasks.put(task);
  });
}
export async function markTask(id: string, completedOn: string | null) {
  if (!(await db.tasks.update(id, { completedOn }))) throw new Error('Tâche introuvable.');
}
export function deleteTask(id: string) {
  return db.tasks.delete(id);
}
