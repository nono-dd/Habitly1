import { describe, expect, it } from 'vitest';
import { parseBackup } from '../lib/backup.ts';
import { badgeById } from '../lib/badges.ts';
import { challengeProgress } from '../lib/challenges.ts';
import { dayKey } from '../lib/frequency.ts';
import { pauseOn } from '../lib/pauses.ts';
import { getCurrentStreak } from '../lib/streaks.ts';
import { buildDemo } from './demoData.ts';

// Milieu de mois, tout début, dernier jour, 29 février, changement d'heure.
const JOURS = ['2026-12-26T14:00', '2027-01-01T00:05', '2027-08-31T23:30', '2028-02-29T09:00', '2027-03-28T03:30'];

describe.each(JOURS)('données de démonstration, le %s', (jour) => {
  const now = new Date(jour);
  const demo = buildDemo(now);
  const suivi = (id: string) => demo.habitLogs.filter((l) => l.habitId === id);

  it('passent les contrôles d’un vrai import', () => {
    const lu = parseBackup(JSON.parse(JSON.stringify(demo)));
    expect(lu).toEqual({ ok: true, data: demo });
  });

  it('ne contiennent ni doublon, ni futur, ni lien mort', () => {
    for (const lignes of [demo.habits, demo.habitLogs, demo.goals, demo.milestones, demo.measurements, demo.goalReviews, demo.earnedBadges, demo.challenges]) {
      expect(new Set(lignes.map((l) => l.id)).size).toBe(lignes.length);
    }
    const habitudes = new Set(demo.habits.map((h) => h.id));
    const objectifs = new Set(demo.goals.map((g) => g.id));
    expect(demo.habitLogs.every((l) => habitudes.has(l.habitId) && new Date(l.createdAt) <= now)).toBe(true);
    expect([...demo.measurements, ...demo.milestones, ...demo.goalReviews].every((x) => objectifs.has(x.goalId))).toBe(true);
    expect(demo.earnedBadges.every((b) => badgeById(b.badgeType) && new Date(b.earnedAt) <= now)).toBe(true);
  });

  it('montrent chaque état : série longue, série cassée, pause, archive, défis', () => {
    const habitude = (id: string) => demo.habits.find((h) => h.id === `demo-${id}`)!;
    expect(getCurrentStreak(habitude('lecture'), suivi('demo-lecture'), now)).toBeGreaterThanOrEqual(34);
    expect(getCurrentStreak(habitude('sans-ecran'), suivi('demo-sans-ecran'), now)).toBe(0);
    expect(pauseOn(habitude('depenses'), dayKey(now))).toBeTruthy();
    expect(demo.habits.filter((h) => h.archived)).toHaveLength(1);
    expect(
      demo.challenges.map((c) => challengeProgress(c, demo.habits.find((h) => h.id === c.habitId), suivi(c.habitId), now).status),
    ).toEqual(['ongoing', 'upcoming', 'success', 'failed']);
  });
});
