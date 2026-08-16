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

/* Le filtre doit s'appliquer AVANT la découpe : sinon un badge ancien reste
   invisible tant que des check-ins récents saturent la page demandée. */
describe('buildActivityFeed — CHECKLIST', () => {
  const checklist: Habit = {
    ...habit,
    name: 'Routine sport',
    tracking: {
      type: 'CHECKLIST',
      items: [
        { id: 'i1', label: 'Échauffement' },
        { id: 'i2', label: 'Cardio' },
        { id: 'i3', label: 'Étirements' },
      ],
    },
  };

  it('annonce l’avancement, jamais « complétée » sur un jour partiel', () => {
    // Le fil dirait sinon le contraire de la série et de la heatmap, qui
    // comptent ce jour-là comme incomplet.
    const partiel: HabitLog = { ...log('l1', '2026-06-29', '2026-06-29T08:00:00.000Z'), value: 2 };
    const [item] = buildActivityFeed([checklist], [partiel], []);
    expect(item!.title).toBe('Routine sport — 2 / 3 étapes');
    expect(item!.title).not.toContain('complétée');
  });

  it('annonce aussi l’avancement quand toutes les étapes sont cochées', () => {
    const complet: HabitLog = { ...log('l1', '2026-06-29', '2026-06-29T08:00:00.000Z'), value: 3 };
    const [item] = buildActivityFeed([checklist], [complet], []);
    expect(item!.title).toBe('Routine sport — 3 / 3 étapes');
  });
});

describe('buildActivityFeed — filtre par nature', () => {
  /** 5 check-ins récents, 1 badge nettement plus ancien. */
  const logs = ['2026-06-25', '2026-06-26', '2026-06-27', '2026-06-28', '2026-06-29'].map((d, i) =>
    log(`l${i}`, d, `${d}T08:00:00.000Z`),
  );
  const badges: EarnedBadge[] = [
    { id: 'b1', habitId: 'h', badgeType: 'streak_3', earnedAt: '2026-01-05T12:00:00.000Z' },
  ];

  it('sans filtre, une petite page ne montre que le plus récent', () => {
    const feed = buildActivityFeed([habit], logs, badges, 2);
    expect(feed.map((i) => i.key)).toEqual(['c-l4', 'c-l3']);
  });

  it('filtré sur les badges, le badge ancien remonte malgré la petite page', () => {
    const feed = buildActivityFeed([habit], logs, badges, 2, 'badge');
    expect(feed.map((i) => i.key)).toEqual(['b-b1']);
    expect(feed.every((i) => i.kind === 'badge')).toBe(true);
  });

  it('filtré sur les check-ins, aucun badge ne passe', () => {
    const feed = buildActivityFeed([habit], logs, badges, 10, 'completion');
    expect(feed.every((i) => i.kind === 'completion')).toBe(true);
    expect(feed).toHaveLength(5);
  });

  it('le filtre ne change ni le tri ni la pagination', () => {
    const page1 = buildActivityFeed([habit], logs, badges, 2, 'completion');
    expect(page1.map((i) => i.key)).toEqual(['c-l4', 'c-l3']);
    const page2 = buildActivityFeed([habit], logs, badges, 4, 'completion');
    expect(page2.map((i) => i.key)).toEqual(['c-l4', 'c-l3', 'c-l2', 'c-l1']);
  });

  it('les éléments retenus portent bien leur sous-texte (série)', () => {
    const feed = buildActivityFeed([habit], logs, badges, 2, 'completion');
    expect(feed.every((i) => i.meta.length > 0)).toBe(true);
  });
});

/* Supprimer une habitude ne touche ni ses check-ins ni ses badges : le fil doit
   rester lisible avec des données devenues orphelines. */
describe('buildActivityFeed — habitude supprimée', () => {
  const badgeHabitude: EarnedBadge = {
    id: 'b1', habitId: 'disparue', badgeType: 'streak_3', earnedAt: '2026-06-29T12:00:00.000Z',
  };
  const badgeGlobal: EarnedBadge = {
    id: 'b2', badgeType: 'multi_habit', earnedAt: '2026-06-29T13:00:00.000Z',
  };

  it('les check-ins orphelins sont écartés du fil', () => {
    const orphelin = { ...log('l1', '2026-06-29', '2026-06-29T08:00:00.000Z'), habitId: 'disparue' };
    const feed = buildActivityFeed([habit], [orphelin], []);
    expect(feed).toHaveLength(0);
  });

  it('un badge d’habitude supprimée le dit, au lieu de se prétendre global', () => {
    const feed = buildActivityFeed([habit], [], [badgeHabitude]);
    expect(feed[0]?.meta).toBe('Habitude supprimée');
  });

  it('un badge réellement global reste « Toutes habitudes »', () => {
    const feed = buildActivityFeed([habit], [], [badgeGlobal]);
    expect(feed[0]?.meta).toBe('Toutes habitudes');
  });

  it('un badge dont l’habitude vit encore affiche son nom', () => {
    const badge: EarnedBadge = { ...badgeHabitude, habitId: 'h' };
    const feed = buildActivityFeed([habit], [], [badge]);
    expect(feed[0]?.meta).toBe('Méditation');
  });
});
