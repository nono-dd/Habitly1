import { describe, it, expect } from 'vitest';
import type { HabitLog } from '../db/types.ts';
import {
  applyPendingCheckins,
  pendingKey,
  NO_PENDING,
  type PendingCheckins,
} from './optimisticCheckins.ts';

const NOW = new Date('2026-08-11T10:00:00.000Z');

const log = (habitId: string, date: string): HabitLog => ({
  id: `${habitId}-${date}`,
  habitId,
  date,
  createdAt: '2026-08-01T08:00:00.000Z',
});

const pending = (...entries: { habitId: string; date: string; done: boolean }[]): PendingCheckins =>
  new Map(entries.map((e) => [pendingKey(e.habitId, e.date), e]));

describe('applyPendingCheckins', () => {
  it('rien en attente : la même référence est renvoyée (mémos préservés)', () => {
    const logs = [log('a', '2026-08-10')];
    expect(applyPendingCheckins(logs, NO_PENDING, NOW)).toBe(logs);
  });

  it('jour coché sans log : un log synthétique apparaît', () => {
    const result = applyPendingCheckins([], pending({ habitId: 'a', date: '2026-08-11', done: true }), NOW);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ habitId: 'a', date: '2026-08-11', createdAt: NOW.toISOString() });
  });

  it('jour décoché : le log existant disparaît', () => {
    const logs = [log('a', '2026-08-11'), log('b', '2026-08-11')];
    const result = applyPendingCheckins(logs, pending({ habitId: 'a', date: '2026-08-11', done: false }), NOW);
    expect(result.map((l) => l.habitId)).toEqual(['b']);
  });

  it('jour coché déjà présent en base : aucun doublon', () => {
    const logs = [log('a', '2026-08-11')];
    const result = applyPendingCheckins(logs, pending({ habitId: 'a', date: '2026-08-11', done: true }), NOW);
    expect(result).toEqual(logs);
  });

  it('n’affecte que le couple (habitude, jour) visé', () => {
    const logs = [log('a', '2026-08-10'), log('a', '2026-08-11')];
    const result = applyPendingCheckins(logs, pending({ habitId: 'a', date: '2026-08-11', done: false }), NOW);
    expect(result.map((l) => l.date)).toEqual(['2026-08-10']);
  });

  it('plusieurs attentes simultanées, ajouts et retraits mêlés', () => {
    const logs = [log('a', '2026-08-11'), log('b', '2026-08-11')];
    const result = applyPendingCheckins(
      logs,
      pending(
        { habitId: 'a', date: '2026-08-11', done: false },
        { habitId: 'c', date: '2026-08-11', done: true },
        { habitId: 'b', date: '2026-08-10', done: true },
      ),
      NOW,
    );
    expect(result.map((l) => `${l.habitId}:${l.date}`).sort()).toEqual([
      'b:2026-08-10',
      'b:2026-08-11',
      'c:2026-08-11',
    ]);
  });

  it('ne mute pas la liste d’entrée', () => {
    const logs = [log('a', '2026-08-11')];
    applyPendingCheckins(logs, pending({ habitId: 'a', date: '2026-08-11', done: false }), NOW);
    expect(logs).toHaveLength(1);
  });
});

describe('pendingKey', () => {
  it('distingue deux jours de la même habitude', () => {
    expect(pendingKey('a', '2026-08-10')).not.toBe(pendingKey('a', '2026-08-11'));
  });

  it('distingue deux habitudes le même jour', () => {
    expect(pendingKey('a', '2026-08-10')).not.toBe(pendingKey('b', '2026-08-10'));
  });
});

describe('applyPendingCheckins — jour qui porte une note', () => {
  const date = '2026-08-11';
  it('coché puis décoché, la note reste et le jour change', () => {
    const only: HabitLog = { ...log('a', date), value: 0, target: 1, note: 'Malade' };
    const [done] = applyPendingCheckins([only], pending({ habitId: 'a', date, done: true }), NOW);
    expect(done).toMatchObject({ id: only.id, note: 'Malade' });
    expect(done).not.toHaveProperty('value');
    const [open] = applyPendingCheckins([done!], pending({ habitId: 'a', date, done: false }), NOW);
    expect(open).toMatchObject({ value: 0, note: 'Malade' });
  });
});
