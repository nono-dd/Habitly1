import Dexie, { type EntityTable } from 'dexie';
import type { Habit, HabitLog, EarnedBadge } from './types.ts';

/**
 * Instance Dexie (wrapper IndexedDB). C'est le SEUL module qui parle directement
 * à la base : les composants n'y touchent jamais, ils passent par les hooks
 * (src/hooks/) — cf. conventions CLAUDE.md.
 *
 * Index :
 * - habits      : `createdAt` pour trier ; `archived` est un booléen, donc NON
 *                 indexé (IndexedDB n'indexe pas les booléens) — on filtre côté JS.
 *                 La `frequency` est un objet non indexé (pas besoin de la requêter).
 * - habitLogs   : index composé `[habitId+date]` pour garantir l'unicité d'un
 *                 check-in par jour et requêter rapidement « les logs d'aujourd'hui ».
 * - earnedBadges: phase 2.
 */
export const db = new Dexie('habit-tracker') as Dexie & {
  habits: EntityTable<Habit, 'id'>;
  habitLogs: EntityTable<HabitLog, 'id'>;
  earnedBadges: EntityTable<EarnedBadge, 'id'>;
};

db.version(1).stores({
  habits: 'id, createdAt',
  habitLogs: 'id, habitId, date, [habitId+date]',
  earnedBadges: 'id, habitId, badgeType, earnedAt',
});
