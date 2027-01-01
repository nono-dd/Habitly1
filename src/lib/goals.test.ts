import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog, Goal, Milestone, Measurement } from '../db/types.ts';
import {
  milestoneProgress,
  quantitativeProgress,
  unlikelyReading,
  qualitativeProgress,
  qualitativeWeeklySeries,
  goalProgress,
  goalReadings,
  daysRemaining,
  nextMilestone,
  sortGoalsByPriority,
  goalFacts,
  goalForecast,
  describeForecast,
} from './goals.ts';

const ref = new Date(2026, 5, 29); // lundi

const habit: Habit = {
  id: 'h', name: 'Course', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
};

const baseGoal: Goal = {
  id: 'g', title: 'Objectif', description: '', category: '',
  startDate: '2026-06-01', targetDate: '2026-06-30',
  priority: 'medium', tracking: { type: 'MILESTONES' }, status: 'active',
  createdAt: '2026-06-01T00:00:00.000Z',
};

const mkMilestone = (over: Partial<Milestone>): Milestone => ({
  id: 'm', goalId: 'g', title: 'Jalon', done: false, order: 0, ...over,
});

const mkMeasurement = (date: string, value: number, over: Partial<Measurement> = {}): Measurement => ({
  id: `${date}-${value}`, goalId: 'g', date, createdAt: `${date}T08:00:00.000Z`, value, ...over,
});

const mkLog = (date: string): HabitLog => ({
  id: date, habitId: 'h', date, createdAt: `${date}T08:00:00.000Z`,
});

describe('sortGoalsByPriority', () => {
  it('haute → moyenne → basse, puis date de création à priorité égale', () => {
    const goals: Goal[] = [
      { ...baseGoal, id: 'basse', priority: 'low' },
      { ...baseGoal, id: 'moy2', priority: 'medium', createdAt: '2026-06-02T00:00:00.000Z' },
      { ...baseGoal, id: 'haute', priority: 'high' },
      { ...baseGoal, id: 'moy1', priority: 'medium', createdAt: '2026-06-01T00:00:00.000Z' },
    ];
    expect(sortGoalsByPriority(goals).map((g) => g.id)).toEqual(['haute', 'moy1', 'moy2', 'basse']);
  });

  it('ne mute pas le tableau d’entrée', () => {
    const goals: Goal[] = [{ ...baseGoal, priority: 'low' }, { ...baseGoal, id: 'g2', priority: 'high' }];
    sortGoalsByPriority(goals);
    expect(goals[0]!.priority).toBe('low');
  });
});

describe('milestoneProgress', () => {
  it('renvoie 0 pour une liste vide', () => {
    expect(milestoneProgress([])).toBe(0);
  });

  it('renvoie 0 si aucun jalon n’est fait', () => {
    expect(milestoneProgress([mkMilestone({ id: 'a' }), mkMilestone({ id: 'b' })])).toBe(0);
  });

  it('renvoie 100 si tous les jalons sont faits', () => {
    expect(
      milestoneProgress([mkMilestone({ id: 'a', done: true }), mkMilestone({ id: 'b', done: true })]),
    ).toBe(100);
  });

  it('arrondit le pourcentage pour un mélange fait/pas fait', () => {
    const milestones = [
      mkMilestone({ id: 'a', done: true }),
      mkMilestone({ id: 'b', done: false }),
      mkMilestone({ id: 'c', done: false }),
    ];
    expect(milestoneProgress(milestones)).toBe(33); // round(1/3*100)
  });
});

describe('quantitativeProgress', () => {
  const tracking = { type: 'QUANTITATIVE' as const, unit: 'kg', startValue: 80, targetValue: 70 };

  it('renvoie 0 sans aucune mesure', () => {
    expect(quantitativeProgress(tracking, [])).toBe(0);
  });

  it('calcule le ratio (start - dernière) / (start - target) pour un objectif descendant', () => {
    // 80 -> 75 : moitié du chemin vers 70
    expect(quantitativeProgress(tracking, [mkMeasurement('2026-06-10', 75)])).toBe(50);
  });

  it('calcule le ratio pour un objectif ascendant', () => {
    const up = { type: 'QUANTITATIVE' as const, unit: '€', startValue: 0, targetValue: 1000 };
    expect(quantitativeProgress(up, [mkMeasurement('2026-06-10', 250)])).toBe(25);
  });

  it('clampe à 100 si la dernière mesure dépasse la cible', () => {
    expect(quantitativeProgress(tracking, [mkMeasurement('2026-06-10', 60)])).toBe(100);
  });

  it('clampe à 0 si la dernière mesure est au-delà du point de départ', () => {
    expect(quantitativeProgress(tracking, [mkMeasurement('2026-06-10', 85)])).toBe(0);
  });

  it('gère targetValue === startValue avec au moins une mesure (100)', () => {
    const flat = { type: 'QUANTITATIVE' as const, unit: 'kg', startValue: 80, targetValue: 80 };
    expect(quantitativeProgress(flat, [mkMeasurement('2026-06-10', 80)])).toBe(100);
  });

  it('gère targetValue === startValue sans mesure (0)', () => {
    const flat = { type: 'QUANTITATIVE' as const, unit: 'kg', startValue: 80, targetValue: 80 };
    expect(quantitativeProgress(flat, [])).toBe(0);
  });

  it('prend la mesure la plus récente par date, pas la dernière insérée', () => {
    const measurements = [mkMeasurement('2026-06-20', 72), mkMeasurement('2026-06-05', 78)];
    // insérée en second mais datée avant -> ignorée au profit du 06-20
    expect(quantitativeProgress(tracking, measurements)).toBe(80); // (80-72)/(80-70) = 80%
  });

  it('départage par createdAt si deux mesures ont la même date', () => {
    const measurements = [
      mkMeasurement('2026-06-10', 76, { createdAt: '2026-06-10T08:00:00.000Z' }),
      mkMeasurement('2026-06-10', 74, { createdAt: '2026-06-10T20:00:00.000Z' }),
    ];
    expect(quantitativeProgress(tracking, measurements)).toBe(60); // (80-74)/(80-70) = 60%
  });
});

describe('qualitativeProgress', () => {
  const bounds = { startDate: '2026-06-23', targetDate: '2026-06-29' }; // mar -> lun, DAILY

  it('renvoie 0 si l’habitude est introuvable (archivée/supprimée)', () => {
    expect(qualitativeProgress(bounds, undefined, [], ref)).toBe(0);
  });

  it('calcule le taux sur les journées closes de la fenêtre', () => {
    const logs = ['2026-06-23', '2026-06-24', '2026-06-25'].map(mkLog); // 3/7 jours attendus
    expect(qualitativeProgress(bounds, habit, logs, ref)).toBe(50); // 3/6 journées closes
  });

  it('borne la fenêtre à targetDate si déjà dépassée, pas à today', () => {
    const future = new Date(2026, 6, 15); // largement après targetDate
    const logs = ['2026-06-23', '2026-06-24', '2026-06-25', '2026-06-26', '2026-06-27', '2026-06-28', '2026-06-29'].map(mkLog);
    expect(qualitativeProgress(bounds, habit, logs, future)).toBe(100); // 7/7, pas dilué par juillet
  });

  it('renvoie 0 si startDate est dans le futur par rapport à today', () => {
    const futureBounds = { startDate: '2026-07-01', targetDate: '2026-07-31' };
    expect(qualitativeProgress(futureBounds, habit, [], ref)).toBe(0);
  });

  it('renvoie 0 sans crash si aucun jour attendu dans la fenêtre', () => {
    const fridayOnly: Habit = { ...habit, frequency: { type: 'SPECIFIC_DAYS', days: [5] } };
    const noFridayBounds = { startDate: '2026-06-29', targetDate: '2026-06-29' }; // lundi seul, pas vendredi
    expect(qualitativeProgress(noFridayBounds, fridayOnly, [], ref)).toBe(0);
  });
});

describe('qualitativeWeeklySeries', () => {
  const bounds = { startDate: '2026-06-01', targetDate: '2026-06-29' }; // 5 semaines, lun 01/06 -> lun 29/06

  it('renvoie un point par semaine dans la fenêtre, borné à today/targetDate', () => {
    const points = qualitativeWeeklySeries(bounds, habit, [], ref);
    expect(points.length).toBeGreaterThanOrEqual(4);
    expect(points.every((p) => p.pct === 0)).toBe(true); // aucun log
  });

  it('calcule le pourcentage hebdomadaire correctement', () => {
    const logs = ['2026-06-01', '2026-06-02', '2026-06-03'].map(mkLog); // 3 jours de la 1ère semaine
    const points = qualitativeWeeklySeries(bounds, habit, logs, ref);
    expect(points[0]!.weekStart).toBe('2026-06-01');
    expect(points[0]!.pct).toBe(43); // round(3/7*100), semaine pleine (01-07 juin)
  });

  it('renvoie un tableau vide si la fenêtre est entièrement future', () => {
    const futureBounds = { startDate: '2026-07-01', targetDate: '2026-07-31' };
    expect(qualitativeWeeklySeries(futureBounds, habit, [], ref)).toEqual([]);
  });
});

describe('goalProgress', () => {
  const ctx = { milestones: [], measurements: [], habit: undefined, habitLogs: [], today: ref };

  it('dispatch vers milestoneProgress pour MILESTONES', () => {
    const milestones = [mkMilestone({ done: true })];
    expect(goalProgress(baseGoal, { ...ctx, milestones })).toBe(100);
  });

  it('dispatch vers quantitativeProgress pour QUANTITATIVE', () => {
    const goal: Goal = { ...baseGoal, tracking: { type: 'QUANTITATIVE', unit: 'kg', startValue: 80, targetValue: 70 } };
    const measurements = [mkMeasurement('2026-06-10', 75)];
    expect(goalProgress(goal, { ...ctx, measurements })).toBe(50);
  });

  it('dispatch vers qualitativeProgress pour QUALITATIVE', () => {
    const goal: Goal = {
      ...baseGoal, startDate: '2026-06-23', targetDate: '2026-06-29',
      tracking: { type: 'QUALITATIVE', habitId: 'h' },
    };
    const habitLogs = ['2026-06-23'].map(mkLog);
    expect(goalProgress(goal, { ...ctx, habit, habitLogs })).toBe(17); // 1/6 journées closes
  });
});

describe('daysRemaining', () => {
  it('renvoie un nombre positif avant la date cible', () => {
    const goal: Goal = { ...baseGoal, targetDate: '2026-07-04' };
    expect(daysRemaining(goal, ref)).toBe(5);
  });

  it('renvoie 0 le jour de la date cible', () => {
    const goal: Goal = { ...baseGoal, targetDate: '2026-06-29' };
    expect(daysRemaining(goal, ref)).toBe(0);
  });

  it('renvoie un nombre négatif après la date cible dépassée', () => {
    const goal: Goal = { ...baseGoal, targetDate: '2026-06-20' };
    expect(daysRemaining(goal, ref)).toBe(-9);
  });
});

describe('nextMilestone', () => {
  it('renvoie undefined pour une liste vide', () => {
    expect(nextMilestone([])).toBeUndefined();
  });

  it('renvoie undefined si tous les jalons sont faits', () => {
    expect(nextMilestone([mkMilestone({ done: true, order: 0 })])).toBeUndefined();
  });

  it('renvoie le premier jalon non fait trié par order, même désordonné en entrée', () => {
    const milestones = [
      mkMilestone({ id: 'c', order: 2, done: false }),
      mkMilestone({ id: 'a', order: 0, done: true }),
      mkMilestone({ id: 'b', order: 1, done: false }),
    ];
    expect(nextMilestone(milestones)?.id).toBe('b');
  });
});

it('objectif lié à « 3 fois par semaine » : 100 % quand chaque semaine est tenue', () => {
  const thrice: Habit = { ...habit, frequency: { type: 'TIMES_PER_WEEK', times: 3 } };
  const bounds = { startDate: '2026-06-15', targetDate: '2026-06-28' };
  const logs = [15, 17, 20, 22, 26, 28].map((d) => mkLog(`2026-06-${d}`));
  expect(qualitativeProgress(bounds, thrice, logs, ref)).toBe(100);
  expect(qualitativeProgress(bounds, thrice, logs.slice(0, 3), ref)).toBe(50);
  expect(qualitativeWeeklySeries(bounds, thrice, logs.slice(0, 4), ref).map((p) => p.pct)).toEqual([100, 33]);
});

describe('goalFacts : ce que le pourcentage résume', () => {
  const ctx = { milestones: [], measurements: [], habit: undefined, habitLogs: [], today: ref };
  const weight: Goal = { ...baseGoal, tracking: { type: 'QUANTITATIVE', unit: 'kg', startValue: 80, targetValue: 75 } };

  it('étapes, relevés ou jours tenus', () => {
    const milestones = [mkMilestone({ done: true }), mkMilestone({ id: 'n' })];
    expect(goalFacts(baseGoal, { ...ctx, milestones })).toBe('1 étape sur 2');
    expect(goalFacts(weight, { ...ctx, measurements: [mkMeasurement('2026-06-10', 77.2)] })).toBe('77,2 kg, cible 75 kg');
    const linked: Goal = { ...baseGoal, tracking: { type: 'QUALITATIVE', habitId: 'h' } };
    expect(goalFacts(linked, { ...ctx, habit, habitLogs: [mkLog('2026-06-01'), mkLog('2026-06-02')] })).toBe('2 jours sur 28 prévus');
  });

  it('avant le premier relevé, dit d’où l’on part ; sans étape, rien', () => {
    expect(goalFacts(weight, ctx)).toBe('Départ 80 kg, cible 75 kg');
    expect(goalFacts(baseGoal, ctx)).toBeNull();
  });
});

describe('goalForecast', () => {
  const loss = { type: 'QUANTITATIVE' as const, unit: 'kg', startValue: 80, targetValue: 70 };
  const steady = [mkMeasurement('2026-06-01', 80), mkMeasurement('2026-06-11', 79), mkMeasurement('2026-06-21', 78)];

  it('prolonge le rythme des relevés, à la hausse comme à la baisse', () => {
    // 0,1 kg par jour, 8 kg à perdre après le 21 juin : 80 jours plus tard.
    expect(goalForecast(loss, steady, ref)).toEqual(new Date(2026, 8, 9));
    const saving = { type: 'QUANTITATIVE' as const, unit: '€', startValue: 0, targetValue: 400 };
    const saved = [mkMeasurement('2026-06-01', 0), mkMeasurement('2026-06-11', 100), mkMeasurement('2026-06-21', 200)];
    expect(goalForecast(saving, saved, ref)).toEqual(new Date(2026, 6, 11));
  });

  it.each([
    ['deux relevés seulement', steady.slice(0, 2)],
    ['relevés trop rapprochés', [mkMeasurement('2026-06-01', 80), mkMeasurement('2026-06-02', 79), mkMeasurement('2026-06-03', 78)]],
    ['tous le même jour', [80, 79, 78].map((v) => mkMeasurement('2026-06-01', v))],
    ['cible déjà atteinte', [...steady, mkMeasurement('2026-06-28', 69)]],
    ['relevés qui s’éloignent', [mkMeasurement('2026-06-01', 80), mkMeasurement('2026-06-11', 81), mkMeasurement('2026-06-21', 82)]],
    ['relevés immobiles', [mkMeasurement('2026-06-01', 80), mkMeasurement('2026-06-11', 80), mkMeasurement('2026-06-21', 80)]],
    ['date prévue déjà passée', [mkMeasurement('2026-01-01', 80), mkMeasurement('2026-01-11', 75), mkMeasurement('2026-01-21', 71)]],
  ])('se tait : %s', (_, measurements) => {
    expect(goalForecast(loss, measurements, ref)).toBeNull();
  });

  it('s’annonce au tiers de mois près', () => {
    expect([9, 15, 28].map((d) => describeForecast(new Date(2026, 8, d)))).toEqual([
      'début septembre 2026',
      'mi-septembre 2026',
      'fin septembre 2026',
    ]);
  });
});

describe('goalReadings — quantités d’une habitude', () => {
  const lecture = (unit: string): Habit => ({ ...habit, tracking: { type: 'QUANTITY', unit, target: 1, inputMode: 'manual' } });
  const goal = (unit: string, startValue: number, targetValue: number): Goal => ({
    ...baseGoal,
    tracking: { type: 'QUANTITATIVE', unit, startValue, targetValue, habitId: 'h', habitUnit: unit },
  });
  const values = (g: Goal, h: Habit | undefined, amounts: [string, number][], byHand: Measurement[] = []) =>
    goalReadings(g, {
      milestones: [], measurements: byHand, habit: h, today: ref,
      habitLogs: amounts.map(([d, value]) => ({ ...mkLog(d), value })),
    }).map((m) => m.value);

  it('cumule depuis le début de l’objectif, sans compter avant ni après aujourd’hui', () => {
    const amounts: [string, number][] = [['2026-05-31', 50], ['2026-06-01', 10], ['2026-06-03', 0], ['2026-06-04', 5], ['2026-06-30', 9]];
    expect(values(goal('pages', 100, 300), lecture('page'), amounts)).toEqual([110, 115]);
  });

  it('un relevé à la main fixe le total du jour, la suite repart de là', () => {
    const amounts: [string, number][] = [['2026-06-02', 10], ['2026-06-03', 7], ['2026-06-04', 5]];
    expect(values(goal('pages', 0, 100), lecture('pages'), amounts, [mkMeasurement('2026-06-03', 40)])).toEqual([10, 40, 45]);
  });

  it('convertit l’unité, et descend quand l’objectif descend', () => {
    expect(values(goal('h', 0, 50), lecture('min'), [['2026-06-02', 90]])).toEqual([1.5]);
    expect(values(goal('pages', 300, 0), lecture('pages'), [['2026-06-02', 20]])).toEqual([280]);
  });

  it('unité devenue autre : rien ne s’ajoute ; habitude supprimée : les crédits source disparaissent', () => {
    expect(values(goal('pages', 0, 100), lecture('min'), [['2026-06-02', 20]])).toEqual([]);
    expect(values(goal('pages', 0, 100), undefined, [['2026-06-02', 20]])).toEqual([]);
  });
});

describe('unlikelyReading : une valeur à faire confirmer', () => {
  const track = (startValue: number, targetValue: number) => ({ type: 'QUANTITATIVE' as const, unit: 'kg', startValue, targetValue });
  const poids = track(110, 90);

  it.each([0, 10, 69, 131, 900, -5])('110 → 90 kg : %s ne passe pas sans question', (value) => {
    expect(unlikelyReading(poids, undefined, value)).toBe(true);
    expect(unlikelyReading(poids, 108, value)).toBe(true);
  });
  it.each([112, 109.5, 100, 90, 84, 72])('110 → 90 kg : %s est crédible', (value) => {
    expect(unlikelyReading(poids, 108, value)).toBe(false);
  });
  it('un petit écart laisse une marge : 110 → 109 kg accepte 107', () => {
    expect(unlikelyReading(track(110, 109), 110, 107)).toBe(false);
  });
  it('un total parti de zéro : noter l’ajout du jour au lieu du total se voit', () => {
    expect(unlikelyReading(track(0, 1000), 500, 50)).toBe(true);
    expect(unlikelyReading(track(0, 1000), 500, 550)).toBe(false);
    expect(unlikelyReading(track(0, 1000), undefined, 50)).toBe(false);
  });
  it('une dette peut finir à zéro, un solde négatif remonter', () => {
    expect(unlikelyReading(track(5000, 0), 200, 0)).toBe(false);
    expect(unlikelyReading(track(-500, 1000), undefined, -400)).toBe(false);
  });
  it('un dépassement déjà confirmé ne repose pas la question chaque jour', () => {
    expect(unlikelyReading(track(0, 100), 250, 260)).toBe(false);
  });
});

describe('100 % veut dire atteint', () => {
  it('99,6 % du chemin ne s’arrondit pas à 100', () => {
    const up = { type: 'QUANTITATIVE' as const, unit: '€', startValue: 0, targetValue: 1000 };
    expect(quantitativeProgress(up, [mkMeasurement('2026-06-10', 996)])).toBe(99);
    expect(quantitativeProgress(up, [mkMeasurement('2026-06-10', 1000)])).toBe(100);
  });
  it('299 étapes sur 300 non plus', () => {
    const steps = Array.from({ length: 300 }, (_, i) => mkMilestone({ id: String(i), done: i > 0 }));
    expect(milestoneProgress(steps)).toBe(99);
  });
});
