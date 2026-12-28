import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import {
  getCurrentStreak,
  getBestStreak,
  scanStreaks,
  missedExpectedDaysBeforeLastLog,
  countCompleteDays,
  expectedDays,
  describePeriod,
  periodCount,
  quotaFor,
  FREEZE_BANK_CAP,
  recentRecord,
  describeRecord,
} from './streaks.ts';
import { logsByDate } from './tracking.ts';

/** Fige « aujourd'hui » au 2026-06-29 (un lundi) pour des assertions stables. */
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 5, 29, 12, 0, 0));
});
afterEach(() => vi.useRealTimers());

const daily: Habit = {
  id: 'h', name: 'Test', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' }, activeTimerStartedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', archived: false,
};
// lun/mer/ven → getDay 1,3,5
const mwf: Habit = { ...daily, frequency: { type: 'SPECIFIC_DAYS', days: [1, 3, 5] } };
const water: Habit = { ...daily, tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } };

const log = (date: string, value?: number): HabitLog => ({
  id: date,
  habitId: 'h',
  date,
  createdAt: `${date}T08:00:00.000Z`,
  ...(value !== undefined ? { value, target: 2 } : {}),
});

describe('« 2 fois par mois »', () => {
  const twice: Habit = { ...daily, frequency: { type: 'TIMES_PER_MONTH', times: 2 } };
  const day = (key: string) => new Date(`${key}T00:00`);

  it('un quota mensuel ne cree aucun jour fixe attendu', () => {
    const isExpected = expectedDays(twice, logsByDate([log('2026-02-03')]));
    const wanted: string[] = [];
    for (let d = 1; d <= 28; d++) {
      const key = `2026-02-${String(d).padStart(2, '0')}`;
      if (isExpected(day(key))) wanted.push(key);
    }
    expect(wanted).toEqual([]);
    expect(quotaFor(twice, logsByDate([log('2026-02-03')]), day('2026-02-28'), day('2026-03-01'))).toMatchObject({ adjustedQuota: 2, credited: 1 });
  });

  it('la série traverse les mois, et ne casse qu’une fois le mois perdu', () => {
    const logs = ['2026-04-02', '2026-04-28', '2026-05-15', '2026-05-16', '2026-06-01'].map((d) => log(d));
    expect(getCurrentStreak(twice, logs)).toBe(5); // le 29 juin, il reste un jour après aujourd'hui
    expect(getCurrentStreak(twice, logs, day('2026-07-01'))).toBe(0);
    expect(describePeriod(twice, logsByDate(logs), day('2026-06-29'), day('2026-06-29'))).toBe('1 / 2 ce mois-ci');
    expect(describePeriod(twice, logsByDate(logs), day('2026-05-29'), day('2026-06-29'))).toBe('2 / 2 ce mois-là');
  });

  it('un mois pris en route, ou touché par une pause, ne réclame rien', () => {
    const born: Habit = { ...twice, createdAt: '2026-06-10T10:00:00' };
    expect(expectedDays(born, new Map())(day('2026-06-30'))).toBe(false);
    expect(expectedDays(born, new Map())(day('2026-07-31'))).toBe(false);
    expect(quotaFor(born, new Map(), day('2026-06-30'), day('2026-07-01'))?.adjustedQuota).toBe(1);
    const paused: Habit = { ...twice, pauses: [{ from: '2026-03-04', until: '2026-03-05' }] };
    expect(expectedDays(paused, new Map())(day('2026-03-31'))).toBe(false);
  });
});

describe('« tous les 3 jours »', () => {
  const third: Habit = { ...daily, frequency: { type: 'EVERY_N_DAYS', every: 3, from: '2026-06-01' } };

  it('la série suit ses propres dates, même faite en plus entre deux', () => {
    const logs = ['2026-06-19', '2026-06-22', '2026-06-23', '2026-06-25', '2026-06-28'].map((d) => log(d));
    expect(getCurrentStreak(third, logs)).toBe(4);
    expect(getCurrentStreak(third, logs.filter((l) => l.date !== '2026-06-25'))).toBe(1);
    expect(describeRecord(third, { done: 4, expected: 5 })).toBe('4 fois sur les 5 dernières prévues');
  });
});

describe('date de fin', () => {
  const ended: Habit = { ...daily, endDate: '2026-06-20' };

  it('rien n’est attendu après elle, la série reste où elle en était', () => {
    const logs = ['2026-06-18', '2026-06-19', '2026-06-20'].map((d) => log(d));
    expect(getCurrentStreak(ended, logs)).toBe(3);
    expect(expectedDays(ended, new Map())(new Date(2026, 5, 20))).toBe(true);
    expect(expectedDays(ended, new Map())(new Date(2026, 5, 21))).toBe(false);
  });

  it('une semaine coupée par la fin ne réclame rien', () => {
    const thrice: Habit = { ...ended, frequency: { type: 'TIMES_PER_WEEK', times: 3 }, endDate: '2026-06-17' };
    const isExpected = expectedDays(thrice, new Map());
    expect([15, 16, 17, 18, 19, 20, 21].some((d) => isExpected(new Date(2026, 5, d)))).toBe(false);
  });
});

describe('getCurrentStreak (DAILY)', () => {
  it('vaut 0 sans aucun log', () => {
    expect(getCurrentStreak(daily, [])).toBe(0);
  });

  it('compte la série jusqu’à aujourd’hui', () => {
    const logs = ['2026-06-27', '2026-06-28', '2026-06-29'].map((d) => log(d));
    expect(getCurrentStreak(daily, logs)).toBe(3);
  });

  it('aujourd’hui non coché ne casse pas la série (grâce)', () => {
    // logs jusqu’à hier, rien aujourd’hui
    const logs = ['2026-06-27', '2026-06-28'].map((d) => log(d));
    expect(getCurrentStreak(daily, logs)).toBe(2);
  });

  it('un jour passé manqué casse la série', () => {
    // manque le 28, présent 27 et 29
    const logs = ['2026-06-27', '2026-06-29'].map((d) => log(d));
    expect(getCurrentStreak(daily, logs)).toBe(1); // seul aujourd’hui compte
  });

  it('avec `asOf`, recalcule le streak tel qu’il était à une date passée', () => {
    const logs = ['2026-06-27', '2026-06-28', '2026-06-29'].map((d) => log(d));
    expect(getCurrentStreak(daily, logs, new Date(2026, 5, 27))).toBe(1);
    expect(getCurrentStreak(daily, logs, new Date(2026, 5, 28))).toBe(2);
    expect(getCurrentStreak(daily, logs, new Date(2026, 5, 29))).toBe(3);
  });
});

describe('getCurrentStreak (SPECIFIC_DAYS lun/mer/ven)', () => {
  it('ignore les jours non attendus', () => {
    // attendus récents : ven 26, lun 29. Présents tous deux → série 2.
    const logs = ['2026-06-26', '2026-06-29'].map((d) => log(d));
    expect(getCurrentStreak(mwf, logs)).toBe(2);
  });

  it('manquer un jour non attendu n’a aucun effet', () => {
    // present ven 26 et lun 29, samedi/dimanche non attendus → toujours 2
    const logs = ['2026-06-26', '2026-06-29'].map((d) => log(d));
    expect(getCurrentStreak(mwf, logs)).toBe(2);
  });
});

describe('getCurrentStreak (QUANTITY)', () => {
  it('un jour sous l’objectif ne compte pas pour la série', () => {
    const logs = ['2026-06-27', '2026-06-28'].map((d) => log(d, 2)).concat(log('2026-06-29', 1.5));
    // aujourd'hui incomplet (1.5 < 2) mais c'est le jour de référence → grâce, ne casse pas
    expect(getCurrentStreak(water, logs)).toBe(2);
  });

  it('un jour PASSÉ sous l’objectif casse la série', () => {
    const logs = [log('2026-06-27', 2), log('2026-06-28', 1), log('2026-06-29', 2)];
    expect(getCurrentStreak(water, logs)).toBe(1); // le 28 (1L < 2L) casse la série
  });

  it('atteindre l’objectif tout juste compte comme complet', () => {
    const logs = [log('2026-06-29', 2)];
    expect(getCurrentStreak(water, logs)).toBe(1);
  });
});

describe('getBestStreak', () => {
  it('trouve la plus longue série passée même si la série actuelle est courte', () => {
    const logs = [
      '2026-06-10', '2026-06-11', '2026-06-12', '2026-06-13', // série de 4
      '2026-06-29', // série actuelle de 1
    ].map((d) => log(d));
    expect(getBestStreak(daily, logs)).toBe(4);
    expect(getCurrentStreak(daily, logs)).toBe(1);
  });

  it('QUANTITY : les jours sous l’objectif interrompent la série sans compter', () => {
    const logs = [log('2026-06-10', 2), log('2026-06-11', 0.5), log('2026-06-12', 2), log('2026-06-13', 2)];
    expect(getBestStreak(water, logs)).toBe(2); // 12-13, pas 10-13 (11 casse)
  });
});

describe('gel de série (scanStreaks)', () => {
  /** n jours consécutifs de logs se terminant à `end` (inclus). */
  const run = (end: string, n: number): HabitLog[] => {
    const out: HabitLog[] = [];
    const d = new Date(`${end}T12:00:00`);
    for (let i = 0; i < n; i++) {
      out.unshift(log(d.toISOString().slice(0, 10)));
      d.setDate(d.getDate() - 1);
    }
    return out;
  };

  it('7 jours de série rapportent 1 gel en réserve', () => {
    const logs = run('2026-06-29', 7); // 23 → 29
    expect(scanStreaks(daily, logs)).toMatchObject({ current: 7, freezes: 1, frozenDays: [] });
  });

  it('moins de 7 jours : aucun gel, un trou casse la série (comportement historique)', () => {
    const logs = ['2026-06-26', '2026-06-27', '2026-06-29'].map((d) => log(d));
    expect(scanStreaks(daily, logs)).toMatchObject({ current: 1, freezes: 0 });
  });

  it('un jour manqué consomme un gel et la série survit', () => {
    // 20 → 26 complets (7 j, gagne 1 gel), 27 manqué (gelé), 28-29 complets
    const logs = [...run('2026-06-26', 7), log('2026-06-28'), log('2026-06-29')];
    expect(scanStreaks(daily, logs)).toMatchObject({
      current: 9,
      freezes: 0,
      frozenDays: ['2026-06-27'],
    });
  });

  it('deux jours manqués avec un seul gel : le second casse la série', () => {
    // 13 → 19 complets (gagne 1 gel), 20 gelé, 21 casse, 22 → 29 complets (8 j)
    const logs = [...run('2026-06-19', 7), ...run('2026-06-29', 8)];
    const scan = scanStreaks(daily, logs);
    expect(scan.current).toBe(8);
    expect(scan.best).toBe(8); // la première série s'arrête à 7
    expect(scan.frozenDays).toEqual(['2026-06-20']);
    expect(scan.freezes).toBe(1); // regagné au 7e jour de la nouvelle série (le 28)
  });

  it(`la réserve est plafonnée à ${FREEZE_BANK_CAP}`, () => {
    const logs = run('2026-06-29', 28); // 4 × 7 jours sans trou
    expect(scanStreaks(daily, logs).freezes).toBe(FREEZE_BANK_CAP);
  });

  it('le jour de référence incomplet reste une grâce, sans consommer de gel', () => {
    const logs = run('2026-06-28', 7); // rien aujourd'hui (29)
    expect(scanStreaks(daily, logs)).toMatchObject({ current: 7, freezes: 1, frozenDays: [] });
  });

  it('SPECIFIC_DAYS : seuls les jours attendus consomment un gel', () => {
    // lun/mer/ven — 7 jours attendus complets puis vendredi 26 manqué, lundi 29 présent
    // attendus : 10,12,15,17,19,22,24 complets (7 → 1 gel), 26 manqué (gelé), 29 complet
    const days = ['2026-06-10', '2026-06-12', '2026-06-15', '2026-06-17', '2026-06-19', '2026-06-22', '2026-06-24', '2026-06-29'];
    const scan = scanStreaks(mwf, days.map((d) => log(d)));
    expect(scan.current).toBe(8);
    expect(scan.frozenDays).toEqual(['2026-06-26']);
  });

  it('getCurrentStreak et getBestStreak intègrent les gels', () => {
    const logs = [...run('2026-06-26', 7), log('2026-06-28'), log('2026-06-29')];
    expect(getCurrentStreak(daily, logs)).toBe(9);
    expect(getBestStreak(daily, logs)).toBe(9);
  });
});

describe('missedExpectedDaysBeforeLastLog', () => {
  it('compte les jours attendus manqués (DAILY)', () => {
    // avant-dernier 25, dernier 29 → 26,27,28 manqués = 3
    const logs = ['2026-06-25', '2026-06-29'].map((d) => log(d));
    expect(missedExpectedDaysBeforeLastLog(daily, logs)).toBe(3);
  });

  it('ne compte que les jours attendus (lun/mer/ven)', () => {
    // avant-dernier mer 17, dernier lun 29 ; attendus entre : ven19,lun22,mer24,ven26 = 4
    const logs = ['2026-06-17', '2026-06-29'].map((d) => log(d));
    expect(missedExpectedDaysBeforeLastLog(mwf, logs)).toBe(4);
  });

  it('renvoie 0 avec moins de deux logs', () => {
    expect(missedExpectedDaysBeforeLastLog(daily, [log('2026-06-29')])).toBe(0);
  });

  it('QUANTITY : se base sur la présence du log, pas l’atteinte de l’objectif', () => {
    // les deux logs existent (même très en dessous de l'objectif) → aucun jour "manqué"
    const logs = [log('2026-06-25', 0.1), log('2026-06-29', 0.1)];
    expect(missedExpectedDaysBeforeLastLog(water, logs)).toBe(3); // jours calendaires sans AUCUN log
  });
});

describe('countCompleteDays', () => {
  it('BOOLEAN : compte toutes les lignes de log', () => {
    const logs = ['2026-06-27', '2026-06-28', '2026-06-29'].map((d) => log(d));
    expect(countCompleteDays(daily, logs)).toBe(3);
  });

  it('QUANTITY : ne compte que les jours où l’objectif est atteint', () => {
    const logs = [log('2026-06-27', 2), log('2026-06-28', 0.5), log('2026-06-29', 3)];
    expect(countCompleteDays(water, logs)).toBe(2);
  });
});

/* 2026-06-29 est un lundi : les semaines ci-dessous sont celles des 1er, 8, 15 et 22 juin. */
describe('« 3 fois par semaine »', () => {
  const thrice: Habit = { ...daily, frequency: { type: 'TIMES_PER_WEEK', times: 3 } };
  const june = (...days: number[]) => days.map((d) => log(`2026-06-${String(d).padStart(2, '0')}`));
  const at = (day: number) => new Date(2026, 5, day);
  const streakAt = (habit: Habit, logs: HabitLog[], day: number) => scanStreaks(habit, logs, at(day)).current;
  /** Jours attendus de la semaine commençant le lundi donné. */
  const expectedIn = (habit: Habit, logs: HabitLog[], monday: number) => {
    const isExpected = expectedDays(habit, logsByDate(logs));
    return [0, 1, 2, 3, 4, 5, 6].map((i) => monday + i).filter((d) => isExpected(at(d)));
  };

  it('peu importe les jours : la série continue d’une semaine à l’autre', () => {
    expect(streakAt(thrice, june(1, 2, 3, 12, 13, 14, 15, 18, 20), 21)).toBe(9);
  });

  it('aucun jour fixe attendu pour un quota hebdomadaire', () => {
    expect(expectedIn(thrice, june(9, 10, 13), 8)).toEqual([]);
    expect(expectedIn(thrice, june(8), 8)).toEqual([]); // manques en fin de semaine
    expect(expectedIn(thrice, june(13, 14), 8)).toEqual([]);
    expect(expectedIn(thrice, [], 8)).toEqual([]);
  });

  it('une quatrième séance est un bonus : ni attendue, ni comptée dans la série', () => {
    expect(expectedIn(thrice, june(8, 9, 10, 11), 8)).toEqual([]);
    expect(streakAt(thrice, june(8, 9, 10, 11), 14)).toBe(3);
  });

  it('ne casse qu’après la clôture de la semaine', () => {
    const logs = june(1, 2, 3, 8); // semaine du 8 : une seule séance
    expect(streakAt(thrice, logs, 13)).toBe(4); // samedi : samedi et dimanche suffisent encore
    expect(streakAt(thrice, logs, 14)).toBe(4); // aucun échec avant clôture
    expect(streakAt(thrice, logs, 15)).toBe(0);
  });

  it('un quota interrompu perd un seul gel à la clôture, et les jours bonus ne rapportent rien', () => {
    const paused = {...thrice, pauses: [{from: '2026-06-17', until: '2026-06-19'}]};
    const logs = june(1,2,3,4,8,9,10,15);
    expect(scanStreaks(paused,logs,at(21))).toMatchObject({current:7,freezes:1});
    expect(scanStreaks(paused,logs,at(22))).toMatchObject({current:7,freezes:0});
  });

  it('un gel sauve une séance manquée', () => {
    const logs = june(1, 2, 3, 8, 9, 10, 15, 16, 22, 23, 24); // 7e séance le 15, une manque ensuite
    const scan = scanStreaks(thrice, logs, at(28));
    expect(scan).toMatchObject({ current: 11, freezes: 0, frozenDays: ['2026-06-21'] });
  });

  it('même effort, même série que lundi, mercredi et vendredi', () => {
    const logs = june(1, 3, 5, 8, 10, 12, 15, 17, 19, 22);
    expect(scanStreaks(thrice, logs, at(23))).toEqual(scanStreaks(mwf, logs, at(23)));
  });

  it('la semaine de création, prise en route, ne réclame rien ; la suivante si', () => {
    const born = { ...thrice, createdAt: new Date(2026, 5, 11, 9).toISOString() }; // un jeudi
    expect(expectedIn(born, june(13), 8)).toEqual([]);
    expect(quotaFor(born, logsByDate(june(13)), at(13), at(15))).toMatchObject({ adjustedQuota: 2, credited: 1 });
    expect(expectedIn(born, june(13), 15)).toEqual([]);
  });

  it('changer de rythme en route garde la série et ne réclame rien cette semaine-là', () => {
    const changed: Habit = {
      ...thrice,
      frequencyHistory: [{ frequency: { type: 'DAILY' }, until: '2026-06-10' }],
    };
    const logs = june(1, 2, 3, 4, 5, 6, 7, 8, 9);
    expect(streakAt(changed, logs, 14)).toBe(9);
    expect(scanStreaks(changed, logs, at(20))).toMatchObject({ current: 9, freezes: 1 }); // période ouverte
    expect(scanStreaks(changed, logs, at(22))).toMatchObject({ current: 0, freezes: 0 });
  });

  it('une pause ajuste le quota, les déficits ne comptent qu’à la clôture', () => {
    const paused: Habit = { ...thrice, pauses: [{ from: '2026-06-10', until: '2026-06-18' }] };
    const logs = june(1, 2, 3, 22, 23, 24); // rien les 8 et 9 : la semaine restait tenable
    expect(expectedIn(paused, logs, 8)).toEqual([]);
    expect(expectedIn(paused, logs, 15)).toEqual([]);
    expect(streakAt(paused, logs, 24)).toBe(3);
    expect(streakAt(thrice, logs, 24)).toBe(3);
    expect(describePeriod(paused, logsByDate(logs), at(10), at(24))).toBeNull();
  });

  it('compte la semaine, quantités incomplètes exclues', () => {
    const drink: Habit = { ...water, frequency: { type: 'TIMES_PER_WEEK', times: 3 } };
    const logs = [log('2026-06-08', 2), log('2026-06-09', 1), log('2026-06-14', 3), log('2026-06-15', 2)];
    expect(periodCount(drink, logsByDate(logs), at(10))).toEqual({ done: 1, times: 3, period: 'week' });
    expect(periodCount(daily, logsByDate(logs), at(10))).toBeNull();
  });

  it('une semaine tenue n’est pas une pause pour le badge « Reprise »', () => {
    expect(missedExpectedDaysBeforeLastLog(thrice, june(1, 2, 3, 12))).toBe(0);
    expect(missedExpectedDaysBeforeLastLog(thrice, june(1, 2, 3, 22))).toBe(6);
  });

  it('le changement d’heure ne décale pas la semaine', () => {
    // Heure d'hiver dans la nuit du 24 au 25 octobre 2026, un dimanche.
    const logs = ['2026-10-23', '2026-10-24', '2026-10-25'].map((d) => log(d));
    expect(scanStreaks(thrice, logs, new Date(2026, 9, 26)).current).toBe(3);
  });
});

describe('jours passés et pauses', () => {
  const june = (...days: number[]) => days.map((d) => log(`2026-06-${String(d).padStart(2, '0')}`));
  const scan = (habit: Habit, logs: HabitLog[], day = 29) => scanStreaks(habit, logs, new Date(2026, 5, day));

  it('un jour passé ne compte pas et ne casse pas la série', () => {
    const logs = june(25, 26, 28, 29);
    expect(scan(daily, logs).current).toBe(2);
    const skipped: Habit = { ...daily, pauses: [{ from: '2026-06-27', until: '2026-06-28' }] };
    expect(scan(skipped, logs).current).toBe(4);
  });

  it('un jour passé n’use pas de gel', () => {
    const logs = june(15, 16, 17, 18, 19, 20, 21, 23);
    expect(scan(daily, logs, 23)).toMatchObject({ freezes: 0, frozenDays: ['2026-06-22'] });
    const skipped: Habit = { ...daily, pauses: [{ from: '2026-06-22', until: '2026-06-23' }] };
    expect(scan(skipped, logs, 23)).toMatchObject({ current: 8, freezes: 1, frozenDays: [] });
  });

  it('une seance pendant la pause reste une activite hors serie', () => {
    const paused: Habit = { ...daily, pauses: [{ from: '2026-06-20' }] };
    expect(scan(paused, june(18, 19, 25)).current).toBe(2);
  });

  it('au jour de la reprise, les manques recomptent', () => {
    const paused: Habit = { ...daily, pauses: [{ from: '2026-06-20', until: '2026-06-27' }] };
    expect(scan(paused, june(18, 19), 27).current).toBe(2); // grâce du jour même
    expect(scan(paused, june(18, 19), 28).current).toBe(0);
  });

  it('une pause n’est pas un abandon pour le badge « Reprise »', () => {
    const logs = june(10, 20);
    expect(missedExpectedDaysBeforeLastLog(daily, logs)).toBe(9);
    const paused: Habit = { ...daily, pauses: [{ from: '2026-06-11', until: '2026-06-20' }] };
    expect(missedExpectedDaysBeforeLastLog(paused, logs)).toBe(0);
  });
});

describe('recentRecord : ce qui a été tenu quand la série casse', () => {
  const days = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => log(`2026-06-${String(from + i).padStart(2, '0')}`));

  it('un oubli hier ne pèse qu’un jour, et aujourd’hui n’est pas encore manqué', () => {
    const record = recentRecord(daily, days(10, 27))!; // le 28 est manqué, le 29 est aujourd'hui
    expect(record).toEqual({ done: 13, expected: 14 });
    expect(describeRecord(daily, record)).toBe('13 jours sur les 14 derniers prévus');
  });

  it('ne compte que les jours prévus, et ceux en pause n’en sont pas', () => {
    expect(recentRecord(mwf, [log('2026-06-15'), log('2026-06-17'), log('2026-06-22')])).toMatchObject({ done: 3 });
    const paused: Habit = { ...daily, createdAt: '2026-06-20T08:00:00.000Z', pauses: [{ from: '2026-06-23', until: '2026-06-28' }] };
    expect(recentRecord(paused, [log('2026-06-20'), log('2026-06-21')])).toEqual({ done: 2, expected: 4 });
  });

  it('se tait quand il n’y a rien à dire', () => {
    expect(recentRecord(daily, [])).toBeNull();
    const fresh: Habit = { ...daily, createdAt: '2026-06-27T08:00:00.000Z' };
    expect(recentRecord(fresh, [log('2026-06-27')])).toBeNull(); // deux jours : trop peu
  });

  it('« N fois par semaine » se compte en fois', () => {
    const times: Habit = { ...daily, frequency: { type: 'TIMES_PER_WEEK', times: 3 } };
    expect(describeRecord(times, { done: 5, expected: 6 })).toBe('5 fois sur les 6 dernières prévues');
  });
});
