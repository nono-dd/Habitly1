import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog, EarnedBadge } from '../db/types.ts';
import { buildActivityFeed } from './activity.ts';

const habit: Habit = {
  id: 'h', name: 'Méditation', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
};

const log = (id: string, date: string, createdAt: string): HabitLog => ({
  id,
  habitId: 'h',
  date,
  createdAt,
});

describe('buildActivityFeed', () => {
  it('trie check-ins et badges du plus récent au plus ancien', () => {
    const logs = [
      log('l1', '2026-06-28', '2026-06-28T08:00:00.000Z'),
      log('l2', '2026-06-29', '2026-06-29T07:00:00.000Z'),
    ];
    const badges: EarnedBadge[] = [
      { id: 'b1', habitId: 'h', badgeType: 'streak_3', earnedAt: '2026-06-29T12:00:00.000Z' },
    ];
    const feed = buildActivityFeed([habit], logs, badges);
    expect(feed.map((i) => i.key)).toEqual(['b-b1', 'c-l2', 'c-l1']);
  });

  it('ignore les logs dont l’habitude n’existe plus, sans planter', () => {
    const logs = [log('orphan', '2026-06-29', '2026-06-29T08:00:00.000Z')];
    const feed = buildActivityFeed([], logs, []);
    expect(feed).toHaveLength(0);
  });

  it('ignore les badges hors catalogue, sans planter', () => {
    const badges: EarnedBadge[] = [
      { id: 'b1', badgeType: 'inconnu', earnedAt: '2026-06-29T08:00:00.000Z' },
    ];
    const feed = buildActivityFeed([habit], [], badges);
    expect(feed).toHaveLength(0);
  });

  it('un badge global (sans habitId) affiche "Toutes habitudes"', () => {
    const badges: EarnedBadge[] = [
      { id: 'g1', badgeType: 'multi_habit', earnedAt: '2026-06-29T08:00:00.000Z' },
    ];
    const feed = buildActivityFeed([habit], [], badges);
    expect(feed[0]!.meta).toBe('Toutes habitudes');
    expect(feed[0]!.accent).toBe(true);
  });

  it('respecte la limite en gardant les plus récents', () => {
    const logs = ['20', '21', '22', '23', '24'].map((d) =>
      log(`l${d}`, `2026-06-${d}`, `2026-06-${d}T08:00:00.000Z`),
    );
    const feed = buildActivityFeed([habit], logs, [], 2);
    expect(feed.map((i) => i.key)).toEqual(['c-l24', 'c-l23']);
  });

  it('le sous-texte d’une complétion est le streak à CE moment-là, pas le streak actuel', () => {
    const logs = [
      log('l27', '2026-06-27', '2026-06-27T08:00:00.000Z'),
      log('l28', '2026-06-28', '2026-06-28T08:00:00.000Z'),
      log('l29', '2026-06-29', '2026-06-29T08:00:00.000Z'),
    ];
    const feed = buildActivityFeed([habit], logs, []);
    const byKey = new Map(feed.map((i) => [i.key, i.meta]));
    expect(byKey.get('c-l27')).toBe('Série de 1 jour'); // singulier
    expect(byKey.get('c-l28')).toBe('Série de 2 jours');
    expect(byKey.get('c-l29')).toBe('Série de 3 jours');
  });

  it('repli sur le jour seul si createdAt est absent (données pré-migration)', () => {
    const legacy = { id: 'old', habitId: 'h', date: '2026-06-15' } as unknown as HabitLog;
    const feed = buildActivityFeed([habit], [legacy], []);
    expect(feed[0]!.hasTime).toBe(false);
    expect(feed[0]!.iso).toBe('2026-06-15');
  });
});
