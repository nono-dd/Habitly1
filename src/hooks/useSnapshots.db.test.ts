/** Copies automatiques, contre une vraie base Dexie. */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db.ts';
import type { Habit } from '../db/types.ts';
import { buildBackup } from '../lib/backup.ts';
import { importBackup, restoreSnapshot } from './useBackup.ts';
import { BEFORE_KEPT, DAILY_KEPT, takeDailySnapshot } from './useSnapshots.ts';

const habit = (id: string): Habit => ({
  id, name: id, icon: 'sun', color: '#7C8BFF', frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
});
const profile = { firstName: 'Test', lastName: '' };
const file = (...ids: string[]) =>
  new File([JSON.stringify(buildBackup(ids.map(habit), [], [], [], [], [], [], []))], 's.json');
const names = async () => (await db.habits.toArray()).map((h) => h.id).sort();
const day = (n: number) => new Date(2026, 7, n, 9);

beforeEach(() => Promise.all([db.habits.clear(), db.habitLogs.clear(), db.goals.clear(), db.snapshots.clear()]));

describe('copie quotidienne', () => {
  it('une par jour, les plus récentes gardées', async () => {
    await db.habits.add(habit('a'));
    for (let n = 1; n <= DAILY_KEPT + 3; n++) await takeDailySnapshot(profile, day(n));
    await takeDailySnapshot(profile, day(DAILY_KEPT + 3));
    const ids = (await db.snapshots.toArray()).map((s) => s.id);
    expect(ids).toHaveLength(DAILY_KEPT);
    expect(ids[0]).toBe('2026-08-04');
  });

  it('une app vidée ne chasse pas les bonnes copies', async () => {
    await takeDailySnapshot(profile, day(1));
    expect(await db.snapshots.count()).toBe(0);
  });

  it('ne contient rien de la section privée', async () => {
    await db.habits.add(habit('a'));
    await takeDailySnapshot(profile, day(1));
    const [copy] = await db.snapshots.toArray();
    expect(Object.keys(JSON.parse(copy!.data)).filter((k) => /private|vault/i.test(k))).toEqual([]);
  });
});

describe('avant un remplacement', () => {
  it('garde ce qui s’en va, et on peut y revenir, dans les deux sens', async () => {
    await db.habits.bulkAdd([habit('a'), habit('b')]);
    await importBackup(file('c'), profile);
    expect(await names()).toEqual(['c']);

    const [before] = await db.snapshots.toArray();
    expect(before).toMatchObject({ kind: 'before', habits: 2 });
    const summary = await restoreSnapshot(before!.id, profile);
    expect(summary.profile).toEqual(profile);
    expect(await names()).toEqual(['a', 'b']);
    expect((await db.snapshots.toArray()).map((s) => s.habits).sort()).toEqual([1, 2]);
  });

  it('un fichier refusé ne change rien et ne crée pas de copie', async () => {
    await db.habits.add(habit('a'));
    await expect(importBackup(new File(['x'], 's.json'), profile)).rejects.toThrow();
    expect(await names()).toEqual(['a']);
    expect(await db.snapshots.count()).toBe(0);
  });

  it('n’en garde que quelques-unes, sans toucher aux quotidiennes', async () => {
    await db.habits.add(habit('a'));
    await takeDailySnapshot(profile, day(1));
    for (let i = 0; i < BEFORE_KEPT + 2; i++) {
      await importBackup(file(`n${i}`), profile);
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(await db.snapshots.where('kind').equals('before').count()).toBe(BEFORE_KEPT);
    expect(await db.snapshots.where('kind').equals('daily').count()).toBe(1);
  });

  it('une copie disparue se dit, sans rien effacer', async () => {
    await db.habits.add(habit('a'));
    await expect(restoreSnapshot('absente', profile)).rejects.toThrow('n’existe plus');
    expect(await names()).toEqual(['a']);
  });
});
