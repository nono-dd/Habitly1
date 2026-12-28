import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import { completionRates, weeklyCompletion, dailyCompletionRatio, weekdayCompletionRates, globalTrend } from './stats.ts';
import { logsByDate } from './tracking.ts';

const ref = new Date(2026, 5, 29); // lundi

const habitA: Habit = {
  id: 'a', name: 'A', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
};
const habitB: Habit = {
  ...habitA,
  id: 'b',
  name: 'B',
  frequency: { type: 'SPECIFIC_DAYS', days: [1, 3, 5] },
};
const habitQ: Habit = {
  ...habitA,
  id: 'q',
  name: 'Q',
  tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' },
};

const mkLog = (habitId: string, date: string): HabitLog => ({
  id: `${habitId}-${date}`,
  habitId,
  date,
  createdAt: `${date}T08:00:00.000Z`,
});

describe('completionRates', () => {
  it('calcule le taux sur la fenêtre demandée (DAILY vs SPECIFIC_DAYS)', () => {
    const logsByHabit = new Map<string, Map<string, HabitLog>>([
      ['a', logsByDate(['2026-06-29', '2026-06-26'].map((d) => mkLog('a', d)))], // 2 / 7 jours attendus
      ['b', logsByDate(['2026-06-29'].map((d) => mkLog('b', d)))], // 1 / 3 jours attendus (lun/mer/ven)
    ]);
    const rates = completionRates([habitA, habitB], logsByHabit, ref, 7);
    expect(rates.find((r) => r.habit.id === 'a')!.pct).toBe(14); // 1/7, jour courant exclu
    expect(rates.find((r) => r.habit.id === 'b')!.pct).toBe(0); // jour courant exclu
  });

  it('renvoie 0% pour une habitude sans aucun log (pas de crash)', () => {
    const rates = completionRates([habitA], new Map(), ref, 7);
    expect(rates[0]!.pct).toBe(0);
  });
});

describe('globalTrend', () => {
  it('null sans habitude (aucun jour attendu)', () => {
    expect(globalTrend([], new Map(), ref, 7)).toBeNull();
  });

  it('taux de la fenêtre courante et delta vs la fenêtre précédente', () => {
    // fenêtre 7 j (23 → 29) : 7/7 ; fenêtre d'avant (16 → 22) : 0/7 → delta +100
    const logsByHabit = new Map<string, Map<string, HabitLog>>([
      ['a', logsByDate(['2026-06-23', '2026-06-24', '2026-06-25', '2026-06-26', '2026-06-27', '2026-06-28', '2026-06-29'].map((d) => mkLog('a', d)))],
    ]);
    expect(globalTrend([habitA], logsByHabit, ref, 7)).toEqual({ pct: 86, done: 6, expected: 7, deltaPct: 86 });
  });

  it('en baisse : delta négatif', () => {
    // courante (23 → 29) : 1/7 = 14 ; d'avant (16 → 22) : 7/7 = 100 → delta -86
    const days = ['2026-06-16', '2026-06-17', '2026-06-18', '2026-06-19', '2026-06-20', '2026-06-21', '2026-06-22', '2026-06-29'];
    const logsByHabit = new Map([['a', logsByDate(days.map((d) => mkLog('a', d)))]]);
    expect(globalTrend([habitA], logsByHabit, ref, 7)).toEqual({ pct: 14, done: 1, expected: 7, deltaPct: -72 });
  });

  it('SPECIFIC_DAYS : seuls les jours attendus comptent dans les deux fenêtres', () => {
    // lun/mer/ven — courante (23 → 29) : mer 24, ven 26, lun 29 → 3 attendus
    const logsByHabit = new Map([['b', logsByDate([mkLog('b', '2026-06-24')])]]);
    expect(globalTrend([habitB], logsByHabit, ref, 7)?.pct).toBe(33);
  });
});

describe('weeklyCompletion', () => {
  const logs: HabitLog[] = [
    ...['2026-06-22', '2026-06-24', '2026-06-26', '2026-06-29'].map((d) => mkLog('a', d)),
    ...['2026-06-22', '2026-06-24', '2026-06-26'].map((d) => mkLog('b', d)),
  ];

  it('agrège par semaine lun→dim et exclut les jours futurs de la semaine en cours', () => {
    const bars = weeklyCompletion([habitA, habitB], logs, ref, 2);
    expect(bars.map((b) => b.label)).toEqual(['S-2', 'S-1']);
    // Semaine pleine (22→28) : A 7 jours attendus (3 faits), B 3 jours attendus (3 faits) → 6/10
    expect(bars[0]!.pct).toBe(0);
    // Semaine en cours : seul aujourd'hui (29, lundi) compte → A 1/1, B 0/1 → 1/2
    expect(bars[1]!.pct).toBe(60);
  });

  it('n’a pas de taux sur une fenêtre sans aucune habitude', () => {
    const bars = weeklyCompletion([], logs, ref, 1);
    expect(bars[0]!.pct).toBeNull();
  });
});

describe('dailyCompletionRatio', () => {
  it('ignore les habitudes non dues ce jour-là (SPECIFIC_DAYS)', () => {
    // 23 juin 2026 = mardi : A (DAILY) due, B (lun/mer/ven) non due -> exclue du ratio.
    const logsByHabit = new Map<string, Map<string, HabitLog>>([
      ['a', logsByDate([mkLog('a', '2026-06-23')])],
    ]);
    expect(dailyCompletionRatio([habitA, habitB], logsByHabit, new Date(2026, 5, 23))).toBe(100);
  });

  it('renvoie null (pas 0) si aucune habitude n’est due ce jour-là', () => {
    // mardi : B (lun/mer/ven) seule, non due -> aucune donnée, pas "tout raté".
    expect(dailyCompletionRatio([habitB], new Map(), new Date(2026, 5, 23))).toBeNull();
  });

  it('QUANTITY sans log compte comme non complet, pas comme une exception', () => {
    expect(dailyCompletionRatio([habitQ], new Map(), ref)).toBe(0);
  });
});

describe('jours antérieurs à la création (firstCountedDay)', () => {
  const recent: Habit = { ...habitA, id: 'r', createdAt: '2026-06-27T12:00:00.000Z' };

  it('completionRates ne les compte pas comme attendus', () => {
    // Née le 27 juin : 3 jours d'existence sur la fenêtre de 7, tous faits → 100 %.
    const logsByHabit = new Map([
      ['r', logsByDate(['2026-06-27', '2026-06-28', '2026-06-29'].map((d) => mkLog('r', d)))],
    ]);
    expect(completionRates([recent], logsByHabit, ref, 7)[0]!.pct).toBe(100);
  });

  it('globalTrend : fenêtre précédente sans existence → delta null', () => {
    const logsByHabit = new Map([['r', logsByDate([mkLog('r', '2026-06-29')])]]);
    // Courante (23 → 29) : 3 jours comptés (27, 28, 29), 1 fait → 33 %.
    expect(globalTrend([recent], logsByHabit, ref, 7)).toEqual({ pct: 0, done: 0, expected: 2, deltaPct: null });
  });

  it('dailyCompletionRatio : null (pas 0) un jour où l’habitude n’existait pas', () => {
    expect(dailyCompletionRatio([recent], new Map(), new Date(2026, 5, 25))).toBeNull();
  });

  it('weeklyCompletion ne pénalise pas les semaines d’avant la création', () => {
    const monday: Habit = { ...habitA, id: 'm', createdAt: '2026-06-29T12:00:00.000Z' };
    const bars = weeklyCompletion([monday], [mkLog('m', '2026-06-29')], ref, 2);
    expect(bars[0]!.pct).toBeNull(); // S-1 : aucune existence → rien d'attendu
    expect(bars[1]!.pct).toBeNull(); // cette semaine : 1/1
  });

  it('un log rétroactif antérieur à la création réintègre ces jours', () => {
    const logsByHabit = new Map([['r', logsByDate([mkLog('r', '2026-06-23')])]]);
    // Le log du 23 fait démarrer le comptage au 23 : 7 jours attendus, 1 fait.
    expect(completionRates([recent], logsByHabit, ref, 7)[0]!.pct).toBe(17);
  });
});

describe('weekdayCompletionRates', () => {
  it('agrège dans l’ordre lundi→dimanche', () => {
    const rates = weekdayCompletionRates([habitA], new Map(), ref, 7);
    expect(rates.map((r) => r.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
  });

  it('calcule pct et sampleSize sur une fenêtre connue (7 derniers jours, un de chaque jour)', () => {
    const logsByHabit = new Map<string, Map<string, HabitLog>>([
      ['a', logsByDate(['2026-06-23', '2026-06-29'].map((d) => mkLog('a', d)))], // mardi + lundi complets
    ]);
    const rates = weekdayCompletionRates([habitA], logsByHabit, ref, 7);
    expect(rates.find((r) => r.weekday === 1)).toMatchObject({ pct: 0, sampleSize: 1 }); // lundi 29
    expect(rates.find((r) => r.weekday === 2)).toMatchObject({ pct: 100, sampleSize: 1 }); // mardi 23
    expect(rates.find((r) => r.weekday === 3)).toMatchObject({ pct: 0, sampleSize: 1 }); // mercredi 24, attendu mais pas loggé
  });

  it('sampleSize à 0 pour un jour de semaine jamais dû sur la fenêtre (SPECIFIC_DAYS)', () => {
    // B = lun/mer/ven uniquement : samedi n'a jamais de jour attendu.
    const rates = weekdayCompletionRates([habitB], new Map(), ref, 7);
    expect(rates.find((r) => r.weekday === 6)).toMatchObject({ pct: 0, sampleSize: 0 });
  });
});

describe('« 3 fois par semaine »', () => {
  const thrice: Habit = { ...habitA, frequency: { type: 'TIMES_PER_WEEK', times: 3 } };
  // Dimanche 28 : la semaine du 22 est finie.
  const sunday = new Date(2026, 5, 28);
  const closed = new Date(2026, 5, 29);
  const logged = (...days: number[]) =>
    new Map([['a', logsByDate(days.map((d) => mkLog('a', `2026-06-${d}`)))]]);

  it('trois séances valent 100 %, une quatrième n’y change rien', () => {
    expect(completionRates([thrice], logged(22, 23, 24), closed, 7)[0]!.pct).toBe(100);
    expect(completionRates([thrice], logged(22, 23, 24, 25), closed, 7)[0]!.pct).toBe(100);
    expect(completionRates([thrice], logged(23), closed, 7)[0]!.pct).toBe(33);
    expect(weeklyCompletion([thrice], [...logged(23, 26).get('a')!.values()], closed, 1)[0]!.pct).toBe(67);
  });

  it('la semaine de création sans séance n’a pas de taux, plutôt que 0 %', () => {
    const born = { ...thrice, createdAt: new Date(2026, 5, 25, 9).toISOString() }; // un jeudi
    expect(completionRates([born], new Map(), closed, 7)[0]!.pct).toBe(0);
  });

  it('un jour sans séance reste neutre tant que la semaine est tenable', () => {
    const logs = logged(22);
    expect(dailyCompletionRatio([thrice], logs, new Date(2026, 5, 22))).toBeNull();
    expect(dailyCompletionRatio([thrice], logs, new Date(2026, 5, 24))).toBeNull();
    expect(dailyCompletionRatio([thrice], logs, sunday)).toBeNull();
  });

  it('n’accuse pas le dimanche : exclu des taux par jour de semaine', () => {
    const rates = weekdayCompletionRates([thrice], logged(22), sunday, 7);
    expect(rates.every((r) => r.sampleSize === 0)).toBe(true);
  });
});
