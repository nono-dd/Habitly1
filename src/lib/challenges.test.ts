import { describe, it, expect } from 'vitest';
import type { Challenge, Habit, HabitLog } from '../db/types.ts';
import { challengeProgress, challengeRoom, sortChallenges, currentMonth, monthLabel } from './challenges.ts';

/** Référence : 15 juin 2026. */
const today = new Date(2026, 5, 15);

const habit: Habit = {
  id: 'h', name: 'Méditation', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' }, activeTimerStartedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', archived: false,
};
const water: Habit = { ...habit, tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } };

const challenge = (over: Partial<Challenge> = {}): Challenge => ({
  id: 'c', habitId: 'h', month: '2026-06', targetDays: 10,
  createdAt: '2026-06-01T00:00:00.000Z', ...over,
});

const log = (date: string, value?: number): HabitLog => ({
  id: date, habitId: 'h', date, createdAt: `${date}T08:00:00.000Z`,
  ...(value !== undefined ? { value } : {}),
});

const juneLogs = (days: number[]) => days.map((d) => log(`2026-06-${String(d).padStart(2, '0')}`));

describe('challengeProgress', () => {
  it('compte les jours complets du mois ciblé uniquement', () => {
    const logs = [...juneLogs([1, 2, 3]), log('2026-05-30'), log('2026-07-01')];
    expect(challengeProgress(challenge(), habit, logs, today)).toMatchObject({
      done: 3,
      target: 10,
      pct: 30,
      status: 'ongoing',
    });
  });

  it('QUANTITY : seuls les jours à l’objectif comptent', () => {
    const logs = [log('2026-06-01', 2), log('2026-06-02', 0.5)];
    expect(challengeProgress(challenge({ habitId: 'h' }), water, logs, today).done).toBe(1);
  });

  it('réussi dès que la cible est atteinte, même en cours de mois', () => {
    const p = challengeProgress(challenge({ targetDays: 3 }), habit, juneLogs([1, 2, 3]), today);
    expect(p.status).toBe('success');
    expect(p.pct).toBe(100);
  });

  it('manqué une fois le mois passé sans atteindre la cible', () => {
    const p = challengeProgress(challenge({ month: '2026-05' }), habit, [log('2026-05-02')], today);
    expect(p.status).toBe('failed');
  });

  it('à venir pour un mois futur', () => {
    expect(challengeProgress(challenge({ month: '2026-07' }), habit, [], today).status).toBe('upcoming');
  });

  it('jours restants dans le mois pour un défi en cours (15 juin → 16 j, fin incluse)', () => {
    expect(challengeProgress(challenge(), habit, [], today).daysLeft).toBe(16);
  });

  it('dit combien de jours restent possibles : un jour manqué met 30 jours hors de portée', () => {
    expect(challengeProgress(challenge(), habit, juneLogs([1, 2]), today).best).toBe(18); // 2 faits + du 15 au 30
    expect(challengeProgress(challenge(), habit, juneLogs([1, 2, 15]), today).best).toBe(18);
    expect(challengeProgress(challenge({ month: '2026-05' }), habit, [log('2026-05-02')], today).best).toBe(1);
  });

  it('habitude supprimée : 0 fait, sans lever', () => {
    expect(challengeProgress(challenge(), undefined, [], today).done).toBe(0);
  });
});

describe('sortChallenges', () => {
  it('en cours/à venir d’abord (mois croissant), puis passés (récent d’abord)', () => {
    const list = [
      challenge({ id: 'passé2', month: '2026-04' }),
      challenge({ id: 'futur', month: '2026-08' }),
      challenge({ id: 'passé1', month: '2026-05' }),
      challenge({ id: 'courant', month: '2026-06' }),
    ];
    expect(sortChallenges(list, today).map((c) => c.id)).toEqual(['courant', 'futur', 'passé1', 'passé2']);
  });
});

describe('helpers de mois', () => {
  it('currentMonth au format yyyy-MM', () => {
    expect(currentMonth(today)).toBe('2026-06');
  });
  it('monthLabel en français', () => {
    expect(monthLabel('2026-11')).toBe('novembre 2026');
  });
});

describe('challengeRoom : ce qui peut encore être fait', () => {
  it('aujourd’hui compte tant qu’il n’est pas fait', () => {
    expect(challengeRoom(habit, juneLogs([1, 2]), '2026-06', today)).toEqual({ done: 2, left: 16 });
    expect(challengeRoom(habit, juneLogs([1, 2, 15]), '2026-06', today)).toEqual({ done: 3, left: 15 });
  });

  it('un mois à venir est entier, un mois passé n’a plus rien à offrir', () => {
    expect(challengeRoom(habit, [], '2026-07', today)).toEqual({ done: 0, left: 31 });
    expect(challengeRoom(habit, [log('2026-05-30')], '2026-05', today)).toEqual({ done: 1, left: 0 });
  });
});
