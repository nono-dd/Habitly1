import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import { logsByDate } from './tracking.ts';
import { buildYearRecap, recapYears, yearToOffer } from './yearRecap.ts';

const read: Habit = {
  id: 'lire', name: 'Lire', icon: 'book', color: '#fff', frequency: { type: 'DAILY' },
  tracking: { type: 'QUANTITY', unit: 'pages', target: 10, inputMode: 'manual' },
  createdAt: '2026-01-01T08:00:00', archived: true, archivedFrom: '2026-03-01', activeTimerStartedAt: null,
};
const bed: Habit = { ...read, id: 'lit', name: 'Faire mon lit', tracking: { type: 'BOOLEAN' }, archived: false, createdAt: '2026-02-01T08:00:00' };
const log = (habitId: string, date: string, value?: number): HabitLog => ({
  id: habitId + date, habitId, date, createdAt: `${date}T08:00:00`, ...(value === undefined ? {} : { value, target: 10 }),
});
const build = (logs: HabitLog[], year: number, today: string) =>
  buildYearRecap(
    [read, bed],
    new Map(['lire', 'lit'].map((id) => [id, logsByDate(logs.filter((l) => l.habitId === id))])),
    [{ id: 'b', badgeType: 'x', earnedAt: '2026-01-05T10:00:00' }],
    year,
    new Date(`${today}T10:00`),
  );

describe('bilan de l’année', () => {
  const logs = [
    log('lire', '2025-12-31', 12), log('lire', '2026-01-01', 12), log('lire', '2026-01-02', 8.5),
    log('lire', '2026-01-03', 20), log('lit', '2026-02-01'), log('lit', '2026-02-02'),
  ];

  it('ne compte que cette année-là, habitudes archivées comprises', () => {
    const recap = build(logs, 2026, '2026-02-03')!;
    expect(recap).toMatchObject({ done: 4, activeDays: 4, perfectDays: 2, badges: 1 });
    expect(recap.habits.map((h) => [h.habit.id, h.done, h.total])).toEqual([
      ['lire', 2, { value: 40.5, unit: 'pages' }], // les jours incomplets comptent dans le total
      ['lit', 2, null],
    ]);
    expect(recap.longest).toMatchObject({ streak: 2 });
    expect(recap.months).toHaveLength(12);
    expect(recap.months[1]!.days).toHaveLength(28);
  });

  it('la journée en cours n’est ni manquée ni parfaite, le reste est à venir', () => {
    const february = build(logs, 2026, '2026-02-03')!.months[1]!;
    expect(february.days[2]).toMatchObject({ ratio: null, future: false });
    expect(february.days[3]).toMatchObject({ ratio: null, future: true });
    expect(february.pct).toBe(50); // « Lire » manquée deux fois, « Faire mon lit » tenue deux fois
  });

  it('une année sans rien n’a pas de bilan, et on ne remonte pas avant la première trace', () => {
    expect(build(logs, 2024, '2026-02-03')).toBeNull();
    expect(recapYears([read, bed], [...logs, log('supprimée', '2019-01-01')], new Date(2026, 1, 3))).toEqual([2025, 2026]);
  });

  it.each([['2026-12-19', null], ['2026-12-20', 2026], ['2027-01-15', 2026], ['2027-01-16', null]])(
    'le %s, propose %s', (day, year) => expect(yearToOffer(new Date(`${day}T12:00`))).toBe(year),
  );
});
