// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Habit } from '../db/types.ts';

vi.mock('../lib/sound.ts', () => ({ armTimerSound: vi.fn(), playTimerDone: vi.fn() }));

import { NoticeBar } from '../components/ui/NoticeBar.tsx';
import { db } from '../db/db.ts';
import { playTimerDone } from '../lib/sound.ts';
import { cancelTimer } from './useHabits.ts';
import { dismissNotice } from './useNotice.ts';
import { useTimerAutoStop } from './useTimerAutoStop.ts';

/** Chrono d'une minute, lancé depuis plus longtemps : à arrêter tout de suite. */
const habit = (): Habit => ({
  id: 'h',
  name: 'Lire',
  icon: 'book',
  color: '#1B3DF2',
  createdAt: '2026-01-01T00:00:00.000Z',
  archived: false,
  frequency: { type: 'DAILY' },
  tracking: { type: 'QUANTITY', unit: 'min', target: 1, inputMode: 'timer' },
  activeTimerStartedAt: new Date(Date.now() - 90_000).toISOString(),
});

function App() {
  useTimerAutoStop();
  return <NoticeBar />;
}

/** Panne d'écriture : la transaction est annulée. Un rejet non traité ferait aussi
 *  échouer Vitest. */
const panne = () => vi.spyOn(db.habitLogs, 'add').mockRejectedValue(new Error('quota'));

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});
afterEach(async () => {
  cleanup();
  act(() => { dismissNotice(); dismissNotice(); });
  vi.restoreAllMocks();
  vi.mocked(playTimerDone).mockClear();
});

it('objectif atteint : enregistre le temps, sonne une fois, sans message', async () => {
  await db.habits.add(habit());
  render(<App />);
  await waitFor(() => expect(playTimerDone).toHaveBeenCalledTimes(1));
  expect((await db.habitLogs.toArray()).map((l) => l.value)).toEqual([1]);
  expect((await db.habits.get('h'))!.activeTimerStartedAt).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('écriture refusée : le dit, garde la session, ne sonne pas et ne réessaie pas chaque seconde', async () => {
  const depart = habit();
  await db.habits.add(depart);
  const add = panne();
  render(<App />);

  expect((await screen.findByRole('alert')).textContent).toContain('Lire');
  await act(() => new Promise((r) => setTimeout(r, 2_300)));

  expect(add).toHaveBeenCalledTimes(1);
  expect(playTimerDone).not.toHaveBeenCalled();
  expect((await db.habits.get('h'))!.activeTimerStartedAt).toBe(depart.activeTimerStartedAt);
  expect(await db.habitLogs.count()).toBe(0);
});

it('« Réessayer » enregistre une seule fois et remplace l’alerte', async () => {
  await db.habits.add(habit());
  const add = panne();
  render(<App />);
  const bouton = await screen.findByRole('button', { name: /Réessayer/ });
  add.mockRestore();
  await act(async () => bouton.click());

  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('enregistré'));
  expect((await db.habitLogs.toArray()).map((l) => l.value)).toEqual([1]);
  expect(playTimerDone).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alert')).toBeNull();
});

it('session annulée après l’échec : l’alerte disparaît', async () => {
  await db.habits.add(habit());
  panne();
  render(<App />);
  await screen.findByRole('alert');
  await act(() => cancelTimer('h'));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
});
