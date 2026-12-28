import Dexie, { type EntityTable } from 'dexie';
import type {
  Habit,
  HabitLog,
  EarnedBadge,
  VaultMeta,
  StoredPrivateHabit,
  StoredPrivateHabitLog,
  StoredPrivateJournalEntry,
  Goal,
  Milestone,
  Measurement,
  GoalReview,
  Challenge,
  Task,
  Snapshot,
} from './types.ts';

/**
 * Instance Dexie (wrapper IndexedDB). C'est le SEUL module qui parle directement
 * à la base : les composants n'y touchent jamais, ils passent par les hooks
 * (src/hooks/) — cf. conventions CLAUDE.md.
 *
 * Index :
 * - habits      : `createdAt` pour trier ; `archived` est un booléen, donc NON
 *                 indexé (IndexedDB n'indexe pas les booléens) — on filtre côté JS.
 *                 La `frequency` est un objet non indexé (pas besoin de la requêter).
 * - habitLogs   : index composé `[habitId+date]` non unique pour retrouver un
 *                 check-in par jour et requêter rapidement « les logs d'aujourd'hui ».
 * - earnedBadges: phase 2.
 * - vault / privateHabits / privateHabitLogs / privateJournalEntries : phase 4
 *   (section privée chiffrée). `privateHabits` n'indexe pas `archived` pour la
 *   même raison que `habits` (booléen, filtré côté JS).
 * - goals / milestones / measurements / goalReviews : phase 5 (objectifs).
 *   `status` sur `goals` est une string (contrairement à `archived`), donc
 *   indexable sans le même problème.
 */
export const db = new Dexie('habit-tracker') as Dexie & {
  tasks: EntityTable<Task, 'id'>;
  habits: EntityTable<Habit, 'id'>;
  habitLogs: EntityTable<HabitLog, 'id'>;
  earnedBadges: EntityTable<EarnedBadge, 'id'>;
  vault: EntityTable<VaultMeta, 'id'>;
  privateHabits: EntityTable<StoredPrivateHabit, 'id'>;
  privateHabitLogs: EntityTable<StoredPrivateHabitLog, 'id'>;
  privateJournalEntries: EntityTable<StoredPrivateJournalEntry, 'id'>;
  goals: EntityTable<Goal, 'id'>;
  milestones: EntityTable<Milestone, 'id'>;
  measurements: EntityTable<Measurement, 'id'>;
  goalReviews: EntityTable<GoalReview, 'id'>;
  challenges: EntityTable<Challenge, 'id'>;
  snapshots: EntityTable<Snapshot, 'id'>;
};

db.version(1).stores({
  habits: 'id, createdAt',
  habitLogs: 'id, habitId, date, [habitId+date]',
  earnedBadges: 'id, habitId, badgeType, earnedAt',
});

// Tables v1 non redéclarées : Dexie fusionne les versions de façon cumulative,
// elles restent intactes. Pas de .upgrade() : on ajoute des object stores, sans
// migrer de contenu existant.
db.version(2).stores({
  vault: 'id',
  privateHabits: 'id, createdAt',
  privateHabitLogs: 'id, habitId, date, [habitId+date]',
  privateJournalEntries: 'id, createdAt',
});

db.version(3).stores({
  goals: 'id, createdAt, status',
  milestones: 'id, goalId, order',
  measurements: 'id, goalId, date',
  goalReviews: 'id, goalId, date',
});

// Défis mensuels : `month` (yyyy-MM) indexé pour trier/filtrer par mois.
db.version(4).stores({
  challenges: 'id, habitId, month',
});

// Copies automatiques (cf. hooks/useSnapshots).
db.version(5).stores({
  snapshots: 'id, kind',
});

db.version(6).stores({ tasks: 'id, date, createdAt, completedOn' });
