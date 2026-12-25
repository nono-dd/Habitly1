import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog, EarnedBadge } from '../db/types.ts';
import { buildWeeklyRecap, currentWeekKey, shouldShowWeeklyRecap } from './weeklyRecap.ts';

/** Référence : lundi 29 juin 2026 → semaine récapitulée : 22 → 28 juin. */
const ref = new Date(2026, 5, 29, 12, 0, 0);

const daily: Habit = {
  id: 'a', name: 'Méditation', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' }, activeTimerStartedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', archived: false,
};
const daily2: Habit = { ...daily, id: 'b', name: 'Lecture' };

const log = (habitId: string, date: string): HabitLog => ({
  id: `${habitId}-${date}`, habitId, date, createdAt: `${date}T08:00:00.000Z`,
});
const badge = (earnedAt: string): EarnedBadge => ({
  id: earnedAt, habitId: 'a', badgeType: 'streak_3', earnedAt,
});

describe('currentWeekKey', () => {
  it('renvoie le lundi de la semaine (semaine commençant lundi)', () => {
    expect(currentWeekKey(ref)).toBe('2026-06-29');
    expect(currentWeekKey(new Date(2026, 6, 5))).toBe('2026-06-29'); // dimanche 5 juillet
  });
});

describe('buildWeeklyRecap', () => {
  it('null sans habitude (rien à raconter)', () => {
    expect(buildWeeklyRecap([], [], [], ref)).toBeNull();
  });

  it('calcule le taux de la semaine écoulée (22 → 28)', () => {
    const logs = ['2026-06-22', '2026-06-23', '2026-06-24', '2026-06-25'].map((d) => log('a', d));
    const recap = buildWeeklyRecap([daily], logs, [], ref);
    expect(recap).toMatchObject({
      weekKey: '2026-06-29',
      startKey: '2026-06-22',
      endKey: '2026-06-28',
      expected: 7,
      done: 4,
      pct: 57,
    });
  });

  it('ignore les logs hors de la semaine récapitulée', () => {
    // logs uniquement cette semaine (29) et il y a 2 semaines (15)
    const logs = [log('a', '2026-06-29'), log('a', '2026-06-15')];
    const recap = buildWeeklyRecap([daily], logs, [], ref);
    expect(recap).toMatchObject({ done: 0, pct: 0 });
  });

  it('delta vs semaine précédente, en points', () => {
    const logs = [
      // semaine 15 → 21 : 2/7 = 29 %
      log('a', '2026-06-15'), log('a', '2026-06-16'),
      // semaine 22 → 28 : 4/7 = 57 %
      ...['2026-06-22', '2026-06-23', '2026-06-24', '2026-06-25'].map((d) => log('a', d)),
    ];
    expect(buildWeeklyRecap([daily], logs, [], ref)?.deltaPct).toBe(28);
  });

  it('désigne l’habitude au meilleur taux', () => {
    const logs = [
      log('a', '2026-06-22'), // Méditation 1/7
      ...['2026-06-22', '2026-06-23', '2026-06-24', '2026-06-25', '2026-06-26', '2026-06-27', '2026-06-28']
        .map((d) => log('b', d)), // Lecture 7/7
    ];
    expect(buildWeeklyRecap([daily, daily2], logs, [], ref)?.bestHabit).toEqual({
      name: 'Lecture',
      pct: 100,
    });
  });

  it('ne compte pas les jours antérieurs à la création (habitude née en cours de semaine)', () => {
    // Créée le jeudi 25 juin : seuls jeu 25 → dim 28 comptent (4 jours attendus).
    const born: Habit = { ...daily, id: 'c', createdAt: '2026-06-25T12:00:00.000Z' };
    const logs = [log('c', '2026-06-25'), log('c', '2026-06-26')];
    expect(buildWeeklyRecap([born], logs, [], ref)).toMatchObject({ expected: 4, done: 2, pct: 50 });
  });

  it('null si l’habitude est née cette semaine (rien à récapituler)', () => {
    const fresh: Habit = { ...daily, id: 'd', createdAt: '2026-06-29T12:00:00.000Z' };
    expect(buildWeeklyRecap([fresh], [log('d', '2026-06-29')], [], ref)).toBeNull();
  });

  it('un log rétroactif antérieur à la création réintègre ces jours', () => {
    // Créée jeudi 25, mais lundi 22 rattrapé via la heatmap → compte depuis le 22.
    const born: Habit = { ...daily, id: 'e', createdAt: '2026-06-25T12:00:00.000Z' };
    expect(buildWeeklyRecap([born], [log('e', '2026-06-22')], [], ref)).toMatchObject({
      expected: 7,
      done: 1,
    });
  });

  it('compte les badges gagnés pendant la semaine récapitulée, pas les autres', () => {
    const badges = [
      badge('2026-06-22T09:00:00.000Z'), // lundi de la semaine récapitulée ✓
      badge('2026-06-28T23:00:00.000Z'), // dimanche ✓
      badge('2026-06-21T09:00:00.000Z'), // semaine d'avant ✗
      badge('2026-06-29T09:00:00.000Z'), // semaine courante ✗
    ];
    const recap = buildWeeklyRecap([daily], [log('a', '2026-06-22')], badges, ref);
    expect(recap?.badgesEarned).toBe(2);
  });
});

describe('shouldShowWeeklyRecap', () => {
  const recap = buildWeeklyRecap([daily], [log('a', '2026-06-22')], [], ref);

  it('affiche un récap existant non masqué', () => {
    expect(shouldShowWeeklyRecap(recap, null)).toBe(true);
    expect(shouldShowWeeklyRecap(recap, '2026-06-22')).toBe(true); // masqué une AUTRE semaine
  });

  it('masqué pour la semaine courante → caché', () => {
    expect(shouldShowWeeklyRecap(recap, '2026-06-29')).toBe(false);
  });

  it('null → jamais affiché', () => {
    expect(shouldShowWeeklyRecap(null, null)).toBe(false);
  });
});

it('« 3 fois par semaine » : la semaine se juge sur 3, pas sur 7', () => {
  const thrice: Habit = { ...daily, frequency: { type: 'TIMES_PER_WEEK', times: 3 } };
  const logs = ['2026-06-23', '2026-06-27'].map((d) => log('a', d));
  expect(buildWeeklyRecap([thrice], logs, [], ref)).toMatchObject({ expected: 3, done: 2, pct: 67 });
});
