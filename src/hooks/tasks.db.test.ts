import 'fake-indexeddb/auto';
import { expect, it, beforeEach } from 'vitest';
import { db } from '../db/db.ts';
import { saveTask, markTask } from './useTasks.ts';
import { taskGroups } from '../lib/tasks.ts';
import { parseBackup } from '../lib/backup.ts';
import { readAll } from './backupTables.ts';
import { importBackup } from './useBackup.ts';

const today = '2026-08-12';
beforeEach(async () => {
  await db.tasks.clear();
});

it('distingue les reports, le jour, les tâches sans date et les tâches futures', async () => {
  for (const date of [null, '2026-08-11', today, '2026-08-13']) await saveTask('Courses', date, '');
  const groups = taskGroups(await db.tasks.toArray(), today);
  expect(groups.pending.map((t) => t.date)).toEqual(['2026-08-11', today]);
  const id = groups.overdue[0]!.id;
  await markTask(id, today);
  await saveTask('Marché', null, 'pain', id);
  expect(taskGroups(await db.tasks.toArray(), today).done[0]?.note).toBe('pain');
  await markTask(id, null);
  expect(taskGroups(await db.tasks.toArray(), today).undated).toHaveLength(2);
});

it('conserve une tâche locale pendant un import ancien et restaure une version 6', async () => {
  await saveTask('Colis', today, '');
  const backup = await readAll(null);
  expect(parseBackup(backup).ok).toBe(true);
  const file = (data: unknown) => ({ text: async () => JSON.stringify(data) }) as File;
  await importBackup(file({ ...backup, version: 5, tasks: undefined }));
  expect(await db.tasks.count()).toBe(1);
  await db.tasks.clear();
  await importBackup(file(backup));
  expect(await db.tasks.toArray()).toEqual(backup.tasks);
  expect(parseBackup({ ...backup, tasks: [...backup.tasks!, ...backup.tasks!] }).ok).toBe(false);
});

it('refuse les dates inexistantes et les noms blancs', async () => {
  await expect(saveTask('Test', '2026-02-29', '')).rejects.toThrow();
  await expect(saveTask(' ', null, '')).rejects.toThrow();
  expect(await db.tasks.count()).toBe(0);
});
