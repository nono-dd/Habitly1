import { describe, it, expect } from 'vitest';
import type {
  Habit,
  HabitLog,
  EarnedBadge,
  Goal,
  Milestone,
  Measurement,
  GoalReview,
  Challenge,
} from '../db/types.ts';
import type { Profile } from './profile.ts';
import { buildBackup, parseBackup } from './backup.ts';

const habit: Habit = {
  id: 'h', name: 'Méditation', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
};
const log: HabitLog = { id: 'l', habitId: 'h', date: '2026-06-29', createdAt: '2026-06-29T08:00:00.000Z' };
const badge: EarnedBadge = { id: 'b', habitId: 'h', badgeType: 'streak_3', earnedAt: '2026-06-29T08:00:00.000Z' };
const goal: Goal = {
  id: 'g', title: 'Courir un 10 km', description: '', category: 'sport',
  startDate: '2026-06-01', targetDate: '2026-09-01', priority: 'medium',
  tracking: { type: 'MILESTONES' }, status: 'active', createdAt: '2026-06-01T00:00:00.000Z',
};
const milestone: Milestone = { id: 'm', goalId: 'g', title: 'Courir 5 km', done: false, order: 0 };
const measurement: Measurement = {
  id: 'me', goalId: 'g', date: '2026-06-15', createdAt: '2026-06-15T08:00:00.000Z', value: 6,
};
const review: GoalReview = { id: 'r', goalId: 'g', date: '2026-06-20T08:00:00.000Z', note: 'Bon rythme.' };
const challenge: Challenge = {
  id: 'c', habitId: 'h', month: '2026-06', targetDays: 20, createdAt: '2026-06-01T00:00:00.000Z',
};
const profile: Profile = { firstName: 'Alex', lastName: 'Durand', birthDate: '1990-05-12' };

function build() {
  return buildBackup(
    [habit], [log], [badge], [goal], [milestone], [measurement], [review], [challenge], profile,
  );
}

describe('buildBackup / parseBackup', () => {
  it('refuse les doublons et les références sans parent, sans jeter de données', () => {
    const base = build();
    for (const invalid of [
      {...base, habits:[habit,habit]},
      {...base, habitLogs:[{...log,habitId:'missing'}]},
      {...base, goals:[{...goal,tracking:{type:'QUALITATIVE',habitId:'missing'}}]},
      {...base, measurements:[{...measurement,goalId:'missing'}]},
      {...base, earnedBadges:[{...badge,habitId:'missing'}]},
    ]) expect(parseBackup(invalid).ok).toBe(false);
  });
  it('aller-retour : un backup construit se reparse à l’identique', () => {
    const result = parseBackup(JSON.parse(JSON.stringify(build())));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.habits).toEqual([habit]);
      expect(result.data.habitLogs).toEqual([log]);
      expect(result.data.earnedBadges).toEqual([badge]);
      expect(result.data.goals).toEqual([goal]);
      expect(result.data.milestones).toEqual([milestone]);
      expect(result.data.measurements).toEqual([measurement]);
      expect(result.data.goalReviews).toEqual([review]);
      expect(result.data.challenges).toEqual([challenge]);
      expect(result.data.profile).toEqual(profile);
    }
  });

  it('produit un fichier version 5', () => {
    expect(build().version).toBe(5);
  });

  it('rejette un fichier qui n’est pas un objet', () => {
    expect(parseBackup('pas un objet').ok).toBe(false);
    expect(parseBackup(null).ok).toBe(false);
    expect(parseBackup(42).ok).toBe(false);
  });

  it('rejette un fichier sans le marqueur "app" attendu', () => {
    const result = parseBackup({ habits: [], habitLogs: [], earnedBadges: [] });
    expect(result.ok).toBe(false);
  });

  it('rejette si habits/habitLogs/earnedBadges ne sont pas des tableaux', () => {
    const result = parseBackup({ app: 'habit-tracker', habits: 'oops', habitLogs: [], earnedBadges: [] });
    expect(result.ok).toBe(false);
  });

  it('rejette un enregistrement malformé (champ requis manquant)', () => {
    const result = parseBackup({
      app: 'habit-tracker',
      habits: [{ id: 'h' }], // pas de `name`
      habitLogs: [],
      earnedBadges: [],
    });
    expect(result.ok).toBe(false);
  });

  it.each([
    ['sans fréquence', { frequency: undefined }],
    ['à fréquence inconnue', { frequency: { type: 'WEEKLY' } }],
    ['à jours précis sans liste de jours', { frequency: { type: 'SPECIFIC_DAYS' } }],
    ['à intervalle nul', { frequency: { type: 'EVERY_N_DAYS', every: 0, from: '2026-01-01' } }],
    ['à départ illisible', { frequency: { type: 'EVERY_N_DAYS', every: 3, from: 'hier' } }],
    ['à fin illisible', { endDate: 'bientôt' }],
    ['à rythme impossible', { frequency: { type: 'TIMES_PER_WEEK', times: 0 } }],
    ['sans date de création', { createdAt: undefined }],
    ['à intervalles impossibles', { tracking: { type: 'QUANTITY', unit: 'min', target: 25, inputMode: 'timer', intervals: { work: 0, rest: 60 } } }],
    ['à suivi incomplet', { tracking: { type: 'CHECKLIST' } }],
  ])('rejette une habitude %s : l’accueil planterait en l’affichant', (_cas, champs) => {
    const result = parseBackup({
      app: 'habit-tracker',
      habits: [{ ...habit, ...champs }],
      habitLogs: [],
      earnedBadges: [],
    });
    expect(result.ok).toBe(false);
  });

  it('conserve « 3 fois par semaine », y compris comme ancien rythme', () => {
    const weekly = { type: 'TIMES_PER_WEEK', times: 3 };
    const saved = { ...habit, frequency: weekly, frequencyHistory: [{ frequency: weekly, until: '2026-06-01' }] };
    const result = parseBackup({ app: 'habit-tracker', habits: [saved], habitLogs: [], earnedBadges: [] });
    expect(result.ok && result.data.habits[0]).toMatchObject(saved);
  });

  it('conserve les jours passés et les pauses, et rejette une pause illisible', () => {
    const lire = (pauses: unknown) =>
      parseBackup({ app: 'habit-tracker', habits: [{ ...habit, pauses }], habitLogs: [], earnedBadges: [] });
    const pauses = [{ from: '2026-06-01', until: '2026-06-02' }, { from: '2026-06-20' }];
    const result = lire(pauses);
    expect(result.ok && result.data.habits[0]!.pauses).toEqual(pauses);
    for (const casse of ['non', [{ until: '2026-06-02' }], [{ from: 'x' }], [{ from: '2026-06-01', until: 'x' }]])
      expect(lire(casse).ok, JSON.stringify(casse)).toBe(false);
  });

  it('accepte une habitude d’avant les types de suivi (champ `tracking` absent)', () => {
    const { tracking: _tracking, ...ancienne } = habit;
    const result = parseBackup({ app: 'habit-tracker', habits: [ancienne], habitLogs: [], earnedBadges: [] });
    expect(result.ok).toBe(true);
  });

  it('accepte un fichier sans exportedAt en retombant sur la date courante', () => {
    const result = parseBackup({ app: 'habit-tracker', habits: [], habitLogs: [], earnedBadges: [] });
    expect(result.ok).toBe(true);
    if (result.ok) expect(typeof result.data.exportedAt).toBe('string');
  });

  it('rétro-compat : un fichier v1 sans champs objectifs s’importe avec des tableaux vides', () => {
    const result = parseBackup({
      app: 'habit-tracker',
      version: 1,
      habits: [habit],
      habitLogs: [log],
      earnedBadges: [badge],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.goals).toEqual([]);
      expect(result.data.milestones).toEqual([]);
      expect(result.data.measurements).toEqual([]);
      expect(result.data.goalReviews).toEqual([]);
      expect(result.data.challenges).toEqual([]);
    }
  });

  it('rétro-compat : un fichier v2 sans défis s’importe avec un tableau vide', () => {
    const result = parseBackup({
      app: 'habit-tracker',
      version: 2,
      habits: [],
      habitLogs: [],
      earnedBadges: [],
      goals: [goal],
      milestones: [],
      measurements: [],
      goalReviews: [],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.goals).toEqual([goal]);
      expect(result.data.challenges).toEqual([]);
    }
  });

  it('rejette un défi malformé ou un champ défis non-tableau', () => {
    const base = { app: 'habit-tracker', habits: [], habitLogs: [], earnedBadges: [] };
    expect(parseBackup({ ...base, challenges: 'oops' }).ok).toBe(false);
    expect(parseBackup({ ...base, challenges: [{ id: 'c', habitId: 'h' }] }).ok).toBe(false); // pas de month/targetDays
  });

  it('rétro-compat : un fichier v3 sans profil s’importe avec profil `null`', () => {
    const result = parseBackup({
      app: 'habit-tracker',
      version: 3,
      habits: [],
      habitLogs: [],
      earnedBadges: [],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.profile).toBeNull();
  });

  it('un profil malformé retombe sur `null` SANS bloquer l’import (contrairement aux tableaux)', () => {
    const result = parseBackup({
      app: 'habit-tracker',
      habits: [],
      habitLogs: [],
      earnedBadges: [],
      profile: { firstName: 'Alex' }, // pas de `lastName`
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.profile).toBeNull();
  });

  it('rejette si un champ objectifs présent n’est pas un tableau', () => {
    const result = parseBackup({
      app: 'habit-tracker',
      habits: [],
      habitLogs: [],
      earnedBadges: [],
      goals: 'oops',
    });
    expect(result.ok).toBe(false);
  });

  it('rejette un objectif malformé (champ requis manquant)', () => {
    const result = parseBackup({
      app: 'habit-tracker',
      habits: [],
      habitLogs: [],
      earnedBadges: [],
      goals: [{ id: 'g' }], // pas de `title`
      milestones: [],
      measurements: [],
      goalReviews: [],
    });
    expect(result.ok).toBe(false);
  });

  it('rejette une étape, un relevé ou une révision malformés', () => {
    const base = { app: 'habit-tracker', habits: [], habitLogs: [], earnedBadges: [], goals: [] };
    expect(parseBackup({ ...base, milestones: [{ id: 'm', goalId: 'g' }] }).ok).toBe(false); // pas de `title`
    expect(parseBackup({ ...base, measurements: [{ id: 'me', goalId: 'g', value: 'oops' }] }).ok).toBe(false);
    expect(parseBackup({ ...base, goalReviews: [{ id: 'r', goalId: 'g' }] }).ok).toBe(false); // pas de `date`
  });

  it('ne fuit jamais les données de la section privée (invariant de sécurité)', () => {
    // Un export public ne doit jamais pouvoir exposer le coffre privé, même par
    // un futur ajout de champ accidentel — garde-fou bon marché, cf. plan phase 4.
    const json = JSON.stringify(build());
    expect(json).not.toMatch(/vault|privateHabits|privateHabitLogs|privateJournalEntries/i);
  });
});
