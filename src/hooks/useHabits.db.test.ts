/**
 * Couche d'ÉCRITURE du chronomètre, contre une vraie base Dexie (cf. l'en-tête
 * de `useHabitLogs.db.test.ts` pour l'ordre d'import imposé par
 * `fake-indexeddb/auto`).
 *
 * Le cycle marche → pause → reprise → arrêt n'était vérifié qu'à la main dans le
 * navigateur. Ce qui se joue ici et nulle part ailleurs : la banque de temps
 * survit bien en base, et la clé qui la porte est réellement SUPPRIMÉE à l'arrêt
 * — c'est sa présence, pas sa valeur, qui distingue une pause d'un chrono au
 * repos (cf. `timerState`).
 */
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Habit } from '../db/types.ts';
import { db } from '../db/db.ts';
import {
  startTimer,
  pauseTimer,
  resumeTimer,
  stopTimer,
  cancelTimer,
} from './useHabits.ts';
import { timerState } from '../lib/tracking.ts';

const DEPART = new Date(2026, 7, 12, 9, 0, 0); // mercredi 12 août 2026, 9 h

const habitude = (): Habit => ({
  id: 'h1',
  name: 'Méditation',
  icon: 'sun',
  color: '#7C8BFF',
  frequency: { type: 'DAILY' },
  tracking: { type: 'QUANTITY', unit: 'min', target: 10, inputMode: 'timer' },
  createdAt: '2026-01-01T00:00:00.000Z',
  archived: false,
  activeTimerStartedAt: null,
});

const lire = () => db.habits.get('h1');
/** Avance l'horloge de `secondes` (seule `Date` est simulée, comme ailleurs). */
const avancer = (secondes: number) =>
  vi.setSystemTime(new Date(Date.now() + secondes * 1_000));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(DEPART);
  await Promise.all([db.habits.clear(), db.habitLogs.clear(), db.earnedBadges.clear()]);
  await db.habits.add(habitude());
});
afterEach(() => vi.useRealTimers());

describe('chronomètre — cycle complet en base', () => {
  it('démarre sans banque', async () => {
    await startTimer('h1');

    const h = await lire();
    expect(h!.activeTimerStartedAt).not.toBeNull();
    expect('timerAccumulatedMs' in h!, 'aucune banque sur un départ à zéro').toBe(false);
    expect(timerState(h!)).toBe('running');
  });

  it('la pause verse le temps couru en banque et fige le départ', async () => {
    await startTimer('h1');
    avancer(120);
    await pauseTimer('h1');

    const h = await lire();
    expect(h!.activeTimerStartedAt).toBeNull();
    expect(h!.timerAccumulatedMs).toBe(120_000);
    expect(timerState(h!)).toBe('paused');
  });

  it('une pause IMMÉDIATE reste une pause (banque à 0, mais clé présente)', async () => {
    // Le cas qui avait cassé la première version : un test `> 0` faisait passer
    // ce chrono pour un chrono au repos, « Reprendre » disparaissait.
    await startTimer('h1');
    await pauseTimer('h1');

    const h = await lire();
    expect(h!.timerAccumulatedMs).toBe(0);
    expect(timerState(h!)).toBe('paused');
  });

  it('le temps n’avance plus pendant la pause', async () => {
    await startTimer('h1');
    avancer(60);
    await pauseTimer('h1');
    avancer(3600); // une heure de pause

    expect((await lire())!.timerAccumulatedMs).toBe(60_000);
  });

  it('la reprise repart d’un nouveau segment sans toucher à la banque', async () => {
    await startTimer('h1');
    avancer(60);
    await pauseTimer('h1');
    avancer(3600);
    await resumeTimer('h1');

    const h = await lire();
    expect(h!.timerAccumulatedMs, 'banque conservée').toBe(60_000);
    expect(h!.activeTimerStartedAt).toBe(new Date().toISOString());
    expect(timerState(h!)).toBe('running');
  });

  it('l’arrêt enregistre la banque ET le segment courant, puis remet à zéro', async () => {
    await startTimer('h1');
    avancer(60); // 1 min
    await pauseTimer('h1');
    avancer(3600); // ne compte pas
    await resumeTimer('h1');
    avancer(60); // 1 min de plus
    await stopTimer('h1');

    const log = await db.habitLogs.where('[habitId+date]').equals(['h1', '2026-08-12']).first();
    expect(log?.value, '1 min avant la pause + 1 min après = 2').toBe(2);

    const h = await lire();
    expect(h!.activeTimerStartedAt).toBeNull();
    expect('timerAccumulatedMs' in h!, 'la clé est SUPPRIMÉE, pas mise à 0').toBe(false);
    expect(timerState(h!)).toBe('idle');
  });

  it('on peut arrêter directement depuis la pause', async () => {
    await startTimer('h1');
    avancer(180); // 3 min
    await pauseTimer('h1');
    await stopTimer('h1');

    const log = await db.habitLogs.where('[habitId+date]').equals(['h1', '2026-08-12']).first();
    expect(log?.value).toBe(3);
    expect(timerState((await lire())!)).toBe('idle');
  });

  it('l’annulation jette la banque sans rien enregistrer', async () => {
    await startTimer('h1');
    avancer(300);
    await pauseTimer('h1');
    await cancelTimer('h1');

    expect(await db.habitLogs.count(), 'aucun check-in écrit').toBe(0);
    const h = await lire();
    expect('timerAccumulatedMs' in h!).toBe(false);
    expect(timerState(h!)).toBe('idle');
  });

  it('« Démarrer » après une pause repart de zéro (la banque est effacée)', async () => {
    await startTimer('h1');
    avancer(600);
    await pauseTimer('h1');
    await startTimer('h1'); // et non `resumeTimer`

    const h = await lire();
    expect('timerAccumulatedMs' in h!, 'le temps d’avant ne doit pas ressurgir').toBe(false);
  });

  it('arrêter un chrono jamais démarré n’écrit rien', async () => {
    await stopTimer('h1');
    expect(await db.habitLogs.count()).toBe(0);
  });
});
