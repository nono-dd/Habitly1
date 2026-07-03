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

/**
 * PHASE 2 — sauvegarde/restauration (pur). Pas de schéma lourd type zod : une
 * validation structurelle à la main suffit pour un outil de backup mono-utilisateur
 * (cf. CLAUDE.md : pas de backend, tout vit côté client → ce fichier est la seule
 * protection contre une perte de données).
 */

export interface BackupFile {
  app: 'habit-tracker';
  /** v1 : habitudes/check-ins/badges. v2 : + objectifs (phase 5). v3 : + défis mensuels. */
  version: 3;
  exportedAt: string;
  habits: Habit[];
  habitLogs: HabitLog[];
  earnedBadges: EarnedBadge[];
  goals: Goal[];
  milestones: Milestone[];
  measurements: Measurement[];
  goalReviews: GoalReview[];
  challenges: Challenge[];
}

export function buildBackup(
  habits: Habit[],
  habitLogs: HabitLog[],
  earnedBadges: EarnedBadge[],
  goals: Goal[],
  milestones: Milestone[],
  measurements: Measurement[],
  goalReviews: GoalReview[],
  challenges: Challenge[],
): BackupFile {
  return {
    app: 'habit-tracker',
    version: 3,
    exportedAt: new Date().toISOString(),
    habits,
    habitLogs,
    earnedBadges,
    goals,
    milestones,
    measurements,
    goalReviews,
    challenges,
  };
}

export type ParseResult = { ok: true; data: BackupFile } | { ok: false; error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isValidHabit(h: unknown): boolean {
  return isRecord(h) && typeof h.id === 'string' && typeof h.name === 'string';
}
function isValidLog(l: unknown): boolean {
  return (
    isRecord(l) && typeof l.id === 'string' && typeof l.habitId === 'string' && typeof l.date === 'string'
  );
}
function isValidBadge(b: unknown): boolean {
  return isRecord(b) && typeof b.id === 'string' && typeof b.badgeType === 'string';
}
function isValidGoal(g: unknown): boolean {
  return isRecord(g) && typeof g.id === 'string' && typeof g.title === 'string';
}
function isValidMilestone(m: unknown): boolean {
  return (
    isRecord(m) && typeof m.id === 'string' && typeof m.goalId === 'string' && typeof m.title === 'string'
  );
}
function isValidMeasurement(m: unknown): boolean {
  return (
    isRecord(m) && typeof m.id === 'string' && typeof m.goalId === 'string' && typeof m.value === 'number'
  );
}
function isValidGoalReview(r: unknown): boolean {
  return (
    isRecord(r) && typeof r.id === 'string' && typeof r.goalId === 'string' && typeof r.date === 'string'
  );
}
function isValidChallenge(c: unknown): boolean {
  return (
    isRecord(c) &&
    typeof c.id === 'string' &&
    typeof c.habitId === 'string' &&
    typeof c.month === 'string' &&
    typeof c.targetDays === 'number'
  );
}

/** Valide la structure d'un fichier importé. Ne valide pas chaque champ en
 *  profondeur (ex. la forme de `Frequency`) — un enregistrement partiellement
 *  malformé s'affichera mal plutôt que de bloquer tout l'import. */
export function parseBackup(raw: unknown): ParseResult {
  if (!isRecord(raw)) return { ok: false, error: 'Fichier invalide.' };
  if (raw.app !== 'habit-tracker') {
    return { ok: false, error: 'Ce fichier ne provient pas de Suivi d’habitudes.' };
  }

  const { habits, habitLogs, earnedBadges } = raw;
  if (!Array.isArray(habits) || !Array.isArray(habitLogs) || !Array.isArray(earnedBadges)) {
    return { ok: false, error: 'Structure de fichier invalide.' };
  }
  if (!habits.every(isValidHabit)) {
    return { ok: false, error: 'Une ou plusieurs habitudes sont invalides.' };
  }
  if (!habitLogs.every(isValidLog)) {
    return { ok: false, error: 'Un ou plusieurs check-ins sont invalides.' };
  }
  if (!earnedBadges.every(isValidBadge)) {
    return { ok: false, error: 'Un ou plusieurs badges sont invalides.' };
  }

  // Rétro-compatibilité v1 : les champs objectifs sont absents → tableaux vides
  // (l'import videra les tables objectifs, cohérent avec le remplacement total).
  // S'ils sont présents (v2), ils doivent être des tableaux valides.
  const goals = raw.goals ?? [];
  const milestones = raw.milestones ?? [];
  const measurements = raw.measurements ?? [];
  const goalReviews = raw.goalReviews ?? [];
  if (
    !Array.isArray(goals) ||
    !Array.isArray(milestones) ||
    !Array.isArray(measurements) ||
    !Array.isArray(goalReviews)
  ) {
    return { ok: false, error: 'Structure de fichier invalide.' };
  }
  if (!goals.every(isValidGoal)) {
    return { ok: false, error: 'Un ou plusieurs objectifs sont invalides.' };
  }
  if (!milestones.every(isValidMilestone)) {
    return { ok: false, error: 'Une ou plusieurs étapes d’objectif sont invalides.' };
  }
  if (!measurements.every(isValidMeasurement)) {
    return { ok: false, error: 'Un ou plusieurs relevés d’objectif sont invalides.' };
  }
  if (!goalReviews.every(isValidGoalReview)) {
    return { ok: false, error: 'Une ou plusieurs révisions d’objectif sont invalides.' };
  }

  // v3 : défis mensuels — même rétro-compatibilité que les objectifs (absent
  // sur v1/v2 → tableau vide, l'import vide la table).
  const challenges = raw.challenges ?? [];
  if (!Array.isArray(challenges)) {
    return { ok: false, error: 'Structure de fichier invalide.' };
  }
  if (!challenges.every(isValidChallenge)) {
    return { ok: false, error: 'Un ou plusieurs défis sont invalides.' };
  }

  return {
    ok: true,
    data: {
      app: 'habit-tracker',
      version: 3,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
      habits: habits as Habit[],
      habitLogs: habitLogs as HabitLog[],
      earnedBadges: earnedBadges as EarnedBadge[],
      goals: goals as Goal[],
      milestones: milestones as Milestone[],
      measurements: measurements as Measurement[],
      goalReviews: goalReviews as GoalReview[],
      challenges: challenges as Challenge[],
    },
  };
}
