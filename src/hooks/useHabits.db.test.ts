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
  updateHabit,
  pauseHabit,
  resumeHabit,
  setDay,
} from './useHabits.ts';
import { isDayComplete, timerState } from '../lib/tracking.ts';
import { getCurrentStreak } from '../lib/streaks.ts';
import { dayKey, isHabitDueOn } from '../lib/frequency.ts';
import { subDays } from 'date-fns';
import { toggleCheckin, addQuantityValue, setQuantityValue } from './useHabitLogs.ts';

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

it('AT-05: switching from quantity to boolean preserves partial and complete historical days', async () => {
  await addQuantityValue('h1', subDays(DEPART, 2), 5);
  await addQuantityValue('h1', subDays(DEPART, 1), 10);
  await updateHabit('h1', { tracking: { type: 'BOOLEAN' } });
  const h = (await lire())!;
  const logs = await db.habitLogs.orderBy('date').toArray();
  expect(logs.map((l) => [l.value, l.target, isDayComplete(h, l)])).toEqual([
    [5, 10, false], [10, 10, true],
  ]);
});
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

  it('plusieurs sessions dans la journée s’additionnent ; la dernière s’arrête à l’objectif', async () => {
    const total = async () => (await db.habitLogs.toArray()).map((l) => [l.date, l.value]);
    await startTimer('h1');
    avancer(6 * 60);
    await stopTimer('h1');
    expect(await total()).toEqual([['2026-08-12', 6]]);

    avancer(9 * 3600); // le soir, oubliée une heure
    await startTimer('h1');
    avancer(3600);
    await stopTimer('h1');
    expect(await total(), '6 min le matin + les 4 qui manquaient').toEqual([['2026-08-12', 10]]);
    expect(isDayComplete((await lire())!, (await db.habitLogs.toArray())[0])).toBe(true);
  });

  it('séance en intervalles : seul l’effort est enregistré', async () => {
    await db.habits.update('h1', { tracking: { type: 'QUANTITY', unit: 'min', target: 10, inputMode: 'timer', intervals: { work: 300, rest: 60 } } });
    await startTimer('h1');
    avancer(8 * 60); // 5 min d'effort, 1 de repos, 2 d'effort
    await stopTimer('h1');
    expect((await db.habitLogs.toArray()).map((l) => l.value)).toEqual([7]);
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

describe('chronomètre oublié — app fermée après l’objectif', () => {
  it('n’enregistre que l’objectif, pas les heures d’app fermée', async () => {
    await startTimer('h1'); // objectif : 10 min
    avancer(8 * 3600);
    await stopTimer('h1');

    const log = await db.habitLogs.where('[habitId+date]').equals(['h1', '2026-08-12']).first();
    expect(log?.value).toBe(10);
  });

  it('rouvert le lendemain, crédite le jour où l’objectif a été atteint', async () => {
    await startTimer('h1');
    avancer(24 * 3600);
    await stopTimer('h1');

    const logs = await db.habitLogs.toArray();
    expect(logs.map((l) => [l.date, l.value])).toEqual([['2026-08-12', 10]]);
  });

  it('tient compte du temps déjà en banque avant une pause', async () => {
    await startTimer('h1');
    avancer(4 * 60);
    await pauseTimer('h1');
    await resumeTimer('h1');
    avancer(8 * 3600);
    await stopTimer('h1');

    expect((await db.habitLogs.toArray())[0]?.value).toBe(10);
  });
});

it('répartit une session avec pause à minuit et résiste au double arrêt',async()=>{
  vi.setSystemTime(new Date(2026,7,12,23,55));
  await startTimer('h1');
  avancer(120);
  await pauseTimer('h1');
  avancer(60);
  await resumeTimer('h1');
  avancer(300);
  await Promise.all([stopTimer('h1'),stopTimer('h1')]);
  const logs=await db.habitLogs.orderBy('date').toArray();
  expect(logs.map(l=>[l.date,l.value])).toEqual([['2026-08-12',4],['2026-08-13',3]]);
});

it('empêche deux démarrages concurrents sans révéler le nom',async()=>{
  await db.habits.add({...habitude(),id:'h2'});
  const result=await Promise.allSettled([startTimer('h1'),startTimer('h2')]);
  expect(result.filter(r=>r.status==='rejected')).toHaveLength(1);
  expect((await db.habits.toArray()).filter(h=>timerState(h)==='running')).toHaveLength(1);
});

describe('updateHabit — modifier une habitude ne réécrit pas son passé', () => {
  const serie = async () => {
    const h = (await lire())!;
    return getCurrentStreak(h, await db.habitLogs.where('habitId').equals('h1').toArray());
  };

  it('oui/non → quantité : les jours déjà validés le restent', async () => {
    await db.habits.update('h1', { tracking: { type: 'BOOLEAN' } });
    for (let i = 1; i <= 20; i++) await toggleCheckin('h1', subDays(DEPART, i));
    expect(await serie()).toBe(20);

    await updateHabit('h1', {
      tracking: { type: 'QUANTITY', unit: 'pages', target: 10, inputMode: 'manual' },
    });
    expect(await serie()).toBe(20);

    // Le nouvel objectif s'applique bien à partir d'aujourd'hui.
    await addQuantityValue('h1', DEPART, 5);
    expect(await serie(), '5 pages sur 10 : pas encore validé').toBe(20);
    await addQuantityValue('h1', DEPART, 5);
    expect(await serie()).toBe(21);
  });

  it('objectif modifie : un ancien resultat sans cible reste incertain', async () => {
    await db.habitLogs.add({ id: 'l', habitId: 'h1', date: '2026-08-11', createdAt: '', value: 10 });
    await updateHabit('h1', {
      tracking: { type: 'QUANTITY', unit: 'min', target: 30, inputMode: 'timer' },
    });
    expect(await serie()).toBe(0);
    expect((await db.habitLogs.get('l'))?.target).toBeUndefined();
    expect((await db.habitLogs.get('l'))?.legacyComplete).toBe(true);
  });

  it('lun/mer/ven → tous les jours : les anciens jours de repos ne cassent rien', async () => {
    const lmv = { type: 'SPECIFIC_DAYS' as const, days: [1, 3, 5] as (1 | 3 | 5)[] };
    await db.habits.update('h1', { tracking: { type: 'BOOLEAN' }, frequency: lmv });
    for (let i = 1; i <= 70; i++) {
      const jour = subDays(DEPART, i);
      if (isHabitDueOn(lmv, jour)) await toggleCheckin('h1', jour);
    }
    const avant = await serie();
    expect(avant).toBe(30);

    const modifiee = await updateHabit('h1', { frequency: { type: 'DAILY' } });
    expect(await serie()).toBe(avant);
    // La fiche ouverte affiche l'habitude renvoyée : elle doit porter l'historique.
    expect(modifiee?.frequencyHistory).toEqual([{ frequency: lmv, until: dayKey(DEPART) }]);
  });

  it('lun/mer/ven → 3 fois par semaine : la série continue, puis changer le nombre s’enregistre', async () => {
    const lmv = { type: 'SPECIFIC_DAYS' as const, days: [1, 3, 5] as (1 | 3 | 5)[] };
    await db.habits.update('h1', { tracking: { type: 'BOOLEAN' }, frequency: lmv });
    for (let i = 1; i <= 70; i++) {
      const jour = subDays(DEPART, i);
      if (isHabitDueOn(lmv, jour)) await toggleCheckin('h1', jour);
    }
    const trois = { type: 'TIMES_PER_WEEK' as const, times: 3 };
    await updateHabit('h1', { frequency: trois });
    expect(await serie()).toBe(30);

    avancer(24 * 3600);
    const quatre = await updateHabit('h1', { frequency: { type: 'TIMES_PER_WEEK', times: 4 } });
    expect(quatre?.frequencyHistory?.map((h) => h.frequency)).toEqual([lmv, trois]);
  });

  it('la nouvelle fréquence s’applique ensuite : un jour manqué compte', async () => {
    const lmv = { type: 'SPECIFIC_DAYS' as const, days: [1, 3, 5] as (1 | 3 | 5)[] };
    await db.habits.update('h1', { tracking: { type: 'BOOLEAN' }, frequency: lmv });
    await toggleCheckin('h1', subDays(DEPART, 2)); // lundi
    await updateHabit('h1', { frequency: { type: 'DAILY' } });
    avancer(2 * 24 * 3600); // vendredi : mercredi et jeudi n'ont pas été faits
    expect(await serie()).toBe(0);
  });

  it('reprendre une habitude terminée : les jours d’arrêt ne deviennent pas des oublis', async () => {
    await db.habits.update('h1', { tracking: { type: 'BOOLEAN' }, endDate: dayKey(subDays(DEPART, 10)) });
    for (const i of [12, 11, 10]) await toggleCheckin('h1', subDays(DEPART, i));
    expect(await serie()).toBe(3);

    const reprise = await updateHabit('h1', { endDate: undefined });
    expect(reprise?.endDate).toBeUndefined();
    expect(reprise?.pauses).toEqual([{ from: dayKey(subDays(DEPART, 9)), until: dayKey(DEPART) }]);
    expect(await serie()).toBe(3);
  });

  it('renommer n’ajoute aucun historique', async () => {
    const h = await updateHabit('h1', { name: 'Autre', frequency: { type: 'DAILY' } });
    expect('frequencyHistory' in h!).toBe(false);
  });
});

describe('passer un jour, mettre en pause', () => {
  const pauses = async () => (await lire())!.pauses;
  const hier = subDays(DEPART, 1);
  const cocher = () => db.habits.update('h1', { tracking: { type: 'BOOLEAN' } });
  const nbLogs = () => db.habitLogs.count();

  it('passer un jour coché retire la coche ; le cocher à nouveau lève le « passé »', async () => {
    await cocher();
    await toggleCheckin('h1', hier);
    await setDay('h1', hier, 'skipped');
    expect(await nbLogs()).toBe(0);
    expect(await pauses()).toEqual([{ from: '2026-08-11', until: '2026-08-12' }]);

    await setDay('h1', hier, 'done');
    await setDay('h1', hier, 'done'); // deux taps : un seul check-in
    expect(await nbLogs()).toBe(1);
    expect(await pauses()).toEqual([]);

    await setDay('h1', hier, 'open');
    expect(await nbLogs()).toBe(0);
  });

  it('passer un jour chiffré garde ce qui a été noté', async () => {
    await addQuantityValue('h1', hier, 4);
    await setDay('h1', hier, 'skipped');
    expect((await db.habitLogs.toArray()).map((l) => l.value)).toEqual([4]);
  });

  it('une semaine de pause, puis reprise anticipée', async () => {
    await pauseHabit('h1', 7);
    expect(await pauses()).toEqual([{ from: '2026-08-12', until: '2026-08-19' }]);
    avancer(3 * 24 * 3600);
    await resumeHabit('h1');
    expect(await pauses()).toEqual([{ from: '2026-08-12', until: '2026-08-15' }]);
  });

  it('modifier l’habitude garde ses pauses', async () => {
    await pauseHabit('h1', null);
    const h = await updateHabit('h1', { name: 'Autre' });
    expect(h!.pauses).toEqual([{ from: '2026-08-12' }]);
  });
});

describe('corriger le total d’un jour', () => {
  const logs = () => db.habitLogs.toArray();

  it('remplace le cumul au lieu de s’y ajouter, sans toucher à la cible figée', async () => {
    await addQuantityValue('h1', DEPART, 100, 'faute de frappe');
    await db.habits.update('h1', {
      tracking: { type: 'QUANTITY', unit: 'min', target: 50, inputMode: 'timer' },
    });

    await setQuantityValue('h1', DEPART, 10);

    const [log, ...reste] = await logs();
    expect(reste).toEqual([]);
    expect(log).toMatchObject({ value: 10, target: 10, note: 'faute de frappe' });
  });

  it('ramené à zéro, le check-in disparaît, sauf s’il porte une note', async () => {
    await addQuantityValue('h1', DEPART, 10);
    await setQuantityValue('h1', DEPART, 0);
    expect(await logs()).toEqual([]);

    await addQuantityValue('h1', DEPART, 10);
    await setQuantityValue('h1', DEPART, 0, 'malade');
    expect((await logs())[0]).toMatchObject({ value: 0, note: 'malade' });
  });

  it('vaut aussi pour un jour passé jamais saisi, et répare la série', async () => {
    const hier = subDays(DEPART, 1);
    await setQuantityValue('h1', hier, 12);
    expect((await logs())[0]).toMatchObject({ date: dayKey(hier), value: 12, target: 10 });
    expect(getCurrentStreak((await lire())!, await logs(), DEPART)).toBe(1);
  });

  it('ne retire jamais un badge déjà gagné', async () => {
    for (let i = 0; i < 7; i++) await addQuantityValue('h1', subDays(DEPART, i), 10);
    const avant = await db.earnedBadges.count();
    expect(avant).toBeGreaterThan(0);
    await setQuantityValue('h1', DEPART, 1);
    expect(await db.earnedBadges.count()).toBe(avant);
  });
});
