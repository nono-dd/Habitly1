/** Aperçu avant restauration, contre une vraie base Dexie : il renseigne et n'écrit rien. */
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db/db.ts';
import { buildBackup } from '../lib/backup.ts';
import type { Habit } from '../db/types.ts';
import { previewBackup } from './useBackup.ts';

const habit = (id: string): Habit => ({
  id, name: id, icon: 'sun', color: '#7C8BFF', frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
});

beforeEach(() => Promise.all([db.habits.clear(), db.habitLogs.clear(), db.goals.clear()]));

describe('previewBackup', () => {
  it('compte ce qui arrive et ce qui partirait, sans rien toucher', async () => {
    await db.habits.bulkAdd([habit('a'), habit('b')]);
    const backup = buildBackup([habit('c')], [], [], [], [], [], [], []);
    const preview = await previewBackup(new File([JSON.stringify(backup)], 's.json'));
    expect(preview).toEqual({
      exportedAt: backup.exportedAt,
      incoming: { habits: 1, habitLogs: 0, goals: 0 },
      current: { habits: 2, habitLogs: 0, goals: 0 },
    });
    expect((await db.habits.toArray()).map((h) => h.id)).toEqual(['a', 'b']);
  });

  it.each([['pas du JSON', 'x'], ['un autre fichier', '{"app":"autre"}']])('refuse %s', async (_, text) => {
    await expect(previewBackup(new File([text], 's.json'))).rejects.toThrow();
  });
});
