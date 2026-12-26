import { describe, it, expect } from 'vitest';
import { subDays } from 'date-fns';
import { habitCorrelations } from './correlations.ts';
import { dayKey } from './frequency.ts';
import type { Habit, HabitLog } from '../db/types.ts';

const ref = new Date(2026, 6, 3);

function makeHabit(id: string, overrides: Partial<Habit> = {}): Habit {
  return {
    id,
    name: id,
    icon: 'sun',
    color: '#7C8BFF',
    frequency: { type: 'DAILY' },
    tracking: { type: 'BOOLEAN' },
    createdAt: '2026-01-01T00:00:00.000Z',
    archived: false,
    activeTimerStartedAt: null,
    ...overrides,
  };
}

/** Construit la map habitId → (date → log) à partir d'offsets de jours (0 = ref). */
function logsFor(entries: Record<string, number[]>): Map<string, Map<string, HabitLog>> {
  const byHabit = new Map<string, Map<string, HabitLog>>();
  for (const [habitId, offsets] of Object.entries(entries)) {
    const byDate = new Map<string, HabitLog>();
    for (const offset of offsets) {
      const date = dayKey(subDays(ref, offset));
      byDate.set(date, {
        id: `${habitId}-${date}`,
        habitId,
        date,
        createdAt: `${date}T08:00:00.000Z`,
      });
    }
    byHabit.set(habitId, byDate);
  }
  return byHabit;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('habitCorrelations', () => {
  it('détecte une corrélation positive parfaite (phi = 1)', () => {
    const a = makeHabit('a');
    const b = makeHabit('b');
    // Faites ensemble un jour sur deux, manquées ensemble l'autre jour.
    const sameDays = range(90).filter((d) => d % 2 === 0);
    const logs = logsFor({ a: sameDays, b: sameDays });

    const out = habitCorrelations([a, b], logs, ref);
    expect(out).toHaveLength(1);
    expect(out[0]!.phi).toBeCloseTo(1);
    expect(out[0]!.pctWhenA).toBe(100);
    expect(out[0]!.pctWhenNotA).toBe(0);
    expect(out[0]!.sample).toBe(90);
  });

  it('détecte une corrélation négative parfaite (phi = -1)', () => {
    const a = makeHabit('a');
    const b = makeHabit('b');
    const even = range(90).filter((d) => d % 2 === 0);
    const odd = range(90).filter((d) => d % 2 === 1);
    const out = habitCorrelations([a, b], logsFor({ a: even, b: odd }), ref);
    expect(out).toHaveLength(1);
    expect(out[0]!.phi).toBeCloseTo(-1);
    expect(out[0]!.pctWhenA).toBe(0);
    expect(out[0]!.pctWhenNotA).toBe(100);
  });

  it('écarte les paires sans lien marqué (|phi| sous le seuil)', () => {
    const a = makeHabit('a');
    const b = makeHabit('b');
    // b est complétée indépendamment de a : moitié des jours pairs, moitié des impairs.
    const logs = logsFor({
      a: range(90).filter((d) => d % 2 === 0),
      b: range(90).filter((d) => d % 4 === 0 || d % 4 === 1),
    });
    expect(habitCorrelations([a, b], logs, ref)).toHaveLength(0);
  });

  it('écarte les paires trop peu échantillonnées (jours communs < minimum)', () => {
    // Dues le même jour de semaine unique → ~13 jours communs sur 90, sous un
    // minimum remonté à 20 pour le test.
    const a = makeHabit('a', { frequency: { type: 'SPECIFIC_DAYS', days: [1] } });
    const b = makeHabit('b', { frequency: { type: 'SPECIFIC_DAYS', days: [1] } });
    const logs = logsFor({ a: range(90), b: range(90) });
    expect(habitCorrelations([a, b], logs, ref, 90, 20)).toHaveLength(0);
  });

  it('écarte une habitude constante (toujours faite : rien à corréler)', () => {
    const a = makeHabit('a');
    const b = makeHabit('b');
    const logs = logsFor({ a: range(90), b: range(90).filter((d) => d % 2 === 0) });
    expect(habitCorrelations([a, b], logs, ref)).toHaveLength(0);
  });

  it('oriente la paire : A est la plus régulière des deux', () => {
    const a = makeHabit('a');
    const b = makeHabit('b');
    // a faite 60 jours ; b faite 30 jours, toujours des jours où a est faite.
    const aDays = range(60);
    const bDays = range(30);
    const out = habitCorrelations([b, a], logsFor({ a: aDays, b: bDays }), ref);
    expect(out).toHaveLength(1);
    expect(out[0]!.a.id).toBe('a');
    expect(out[0]!.b.id).toBe('b');
    expect(out[0]!.phi).toBeGreaterThan(0);
  });

  it('ignore les jours où l’une des deux n’existait pas (pas de faux « double échec »)', () => {
    // a et b existent depuis 20 jours seulement. Sans le clamp sur la création,
    // les ~70 jours vides d'avant compteraient comme « manquées ensemble » et
    // fabriqueraient une corrélation sur du néant.
    const bornDay = dayKey(subDays(ref, 19));
    const a = makeHabit('a', { createdAt: `${bornDay}T12:00:00.000Z` });
    const b = makeHabit('b', { createdAt: `${bornDay}T12:00:00.000Z` });
    const sameDays = range(20).filter((d) => d % 2 === 0);
    const out = habitCorrelations([a, b], logsFor({ a: sameDays, b: sameDays }), ref);
    expect(out).toHaveLength(1);
    expect(out[0]!.sample).toBe(20); // pas 90
    expect(out[0]!.phi).toBeCloseTo(1);
  });

  it('trie du lien le plus fort au plus faible', () => {
    const a = makeHabit('a');
    const b = makeHabit('b');
    const c = makeHabit('c');
    const even = range(90).filter((d) => d % 2 === 0);
    // b = copie parfaite de a ; c = corrélée mais avec du bruit.
    const noisy = range(90).filter((d) => (d % 2 === 0 && d % 10 !== 0) || d % 10 === 1);
    const out = habitCorrelations([a, b, c], logsFor({ a: even, b: even, c: noisy }), ref);
    expect(out.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < out.length; i++) {
      expect(Math.abs(out[i - 1]!.phi)).toBeGreaterThanOrEqual(Math.abs(out[i]!.phi));
    }
    expect(out[0]!.phi).toBeCloseTo(1);
  });
});

it('« 3 fois par semaine » : ses jours sans séance comptent dans le lien', () => {
  const a = makeHabit('a', { frequency: { type: 'TIMES_PER_WEEK', times: 3 } });
  const b = makeHabit('b');
  // Toujours faites ensemble, un jour sur trois.
  const together = range(60).filter((i) => i % 3 === 0);
  const [link] = habitCorrelations([a, b], logsFor({ a: together, b: together }), ref, 60);
  expect(link).toMatchObject({ phi: 1, sample: 60 });
});

it('ne tire aucun lien d’un seul jour sans, ni d’une habitude mensuelle', () => {
  const b = makeHabit('b');
  const allButOne = range(60).filter((i) => i !== 5);
  expect(habitCorrelations([makeHabit('a'), b], logsFor({ a: allButOne, b: allButOne }), ref, 60)).toEqual([]);

  const monthly = makeHabit('a', { frequency: { type: 'TIMES_PER_MONTH', times: 3 } });
  const together = range(60).filter((i) => i % 10 === 0);
  expect(habitCorrelations([monthly, b], logsFor({ a: together, b: together }), ref, 60)).toEqual([]);
});
