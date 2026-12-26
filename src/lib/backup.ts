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

/**
 * PHASE 2 — sauvegarde/restauration (pur). Pas de schéma lourd type zod : une
 * validation structurelle à la main suffit pour un outil de backup mono-utilisateur
 * (cf. CLAUDE.md : pas de backend, tout vit côté client → ce fichier est la seule
 * protection contre une perte de données).
 */

export interface BackupFile {
  app: 'habit-tracker';
  /**
   * v1 : habitudes / check-ins / badges.
   * v2 : + objectifs (phase 5).
   * v3 : + défis mensuels.
   * v4 : + profil — il ne vivait que dans localStorage, donc absent de toute
   *      sauvegarde, et perdu à chaque changement d'appareil.
   * v5 : + étapes des habitudes CHECKLIST, et cible figée sur chaque check-in
   *      (`HabitLog.target`). Puis, sans changer de numéro (champ facultatif) :
   *      anciennes fréquences d'une habitude (`Habit.frequencyHistory`),
   *      le rythme « N fois par semaine » (`TIMES_PER_WEEK`),
   *      les jours passés ou en pause (`Habit.pauses`),
   *      l'habitude qui nourrit un objectif chiffré (`Goal.tracking.habitId`),
   *      les rythmes « N fois par mois » et « tous les N jours », et la date de
   *      fin d'une habitude (`Habit.endDate`).
   *
   * Le numéro est purement documentaire : `parseBackup` ne le lit pas et
   * accepte tous les millésimes, les champs manquants retombant sur des
   * valeurs sûres. C'est ce qui rend un vieux fichier toujours restaurable.
   */
  version: 5;
  exportedAt: string;
  habits: Habit[];
  habitLogs: HabitLog[];
  earnedBadges: EarnedBadge[];
  goals: Goal[];
  milestones: Milestone[];
  measurements: Measurement[];
  goalReviews: GoalReview[];
  challenges: Challenge[];
  /** `null` si l'appelant n'a rien à sauvegarder (ex. tests) — jamais absent :
   *  contrairement aux tableaux ci-dessus, un profil n'a pas d'équivalent
   *  « vide » qui aille de soi. */
  profile: Profile | null;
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
  profile: Profile | null = null,
): BackupFile {
  return {
    app: 'habit-tracker',
    version: 5,
    exportedAt: new Date().toISOString(),
    habits,
    habitLogs,
    earnedBadges,
    goals,
    milestones,
    measurements,
    goalReviews,
    challenges,
    profile,
  };
}

export type ParseResult = { ok: true; data: BackupFile } | { ok: false; error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

const isDayKey = (d: unknown) =>
  typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

function isValidFrequency(f: unknown): boolean {
  if (!isRecord(f)) return false;
  if (f.type === 'DAILY') return true;
  if (f.type === 'TIMES_PER_WEEK') {
    return Number.isInteger(f.times) && (f.times as number) >= 1 && (f.times as number) <= 7;
  }
  if (f.type === 'TIMES_PER_MONTH') {
    return Number.isInteger(f.times) && (f.times as number) >= 1 && (f.times as number) <= 28;
  }
  if (f.type === 'EVERY_N_DAYS') {
    // `every` à zéro ou un départ illisible : plus aucun jour ne serait prévu.
    return Number.isInteger(f.every) && (f.every as number) >= 1 && isDayKey(f.from);
  }
  return (
    f.type === 'SPECIFIC_DAYS' &&
    Array.isArray(f.days) &&
    f.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  );
}
/** Absent sur les habitudes d'avant les types de suivi (cf. `trackingOf`). */
function isValidTracking(t: unknown): boolean {
  if (t === undefined) return true;
  if (!isRecord(t)) return false;
  if (t.type === 'BOOLEAN') return true;
  if (t.type === 'QUANTITY') return typeof t.unit === 'string' && typeof t.target === 'number';
  return (
    t.type === 'CHECKLIST' &&
    Array.isArray(t.items) &&
    t.items.every((i) => isRecord(i) && typeof i.id === 'string' && typeof i.label === 'string')
  );
}
function isValidFrequencyHistory(h: unknown): boolean {
  return (
    h === undefined ||
    (Array.isArray(h) &&
      h.every((p) => isRecord(p) && typeof p.until === 'string' && isValidFrequency(p.frequency)))
  );
}
/** Les écrans mettent ces dates en forme : une date illisible les ferait planter. */
const isDateString = (d: unknown) => typeof d === 'string' && !Number.isNaN(Date.parse(d));
function isValidPauses(p: unknown): boolean {
  return (
    p === undefined ||
    (Array.isArray(p) &&
      p.every(
        (x) =>
          isRecord(x) &&
          isDateString(x.from) &&
          (x.until === undefined || isDateString(x.until)),
      ))
  );
}
/** Exige tout ce que l'accueil lit sans repli possible : un seul de ces champs
 *  manquant fait planter l'écran entier, pas seulement la ligne fautive. */
function isValidHabit(h: unknown): boolean {
  return (
    isRecord(h) &&
    typeof h.id === 'string' &&
    typeof h.name === 'string' &&
    typeof h.color === 'string' &&
    typeof h.createdAt === 'string' &&
    !Number.isNaN(Date.parse(h.createdAt)) &&
    isValidFrequency(h.frequency) &&
    isValidFrequencyHistory(h.frequencyHistory) &&
    isValidPauses(h.pauses) &&
    (h.endDate === undefined || isDayKey(h.endDate)) &&
    isValidTracking(h.tracking)
  );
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
function isValidProfile(p: unknown): p is Profile {
  return (
    isRecord(p) &&
    typeof p.firstName === 'string' &&
    typeof p.lastName === 'string' &&
    (p.birthDate === undefined || typeof p.birthDate === 'string')
  );
}

/** Valide la structure d'un fichier importé. Seuls les champs des habitudes dont
 *  l'absence ferait planter l'app sont vérifiés en profondeur ; ailleurs, un
 *  enregistrement partiellement malformé s'affichera mal plutôt que de bloquer
 *  tout l'import. */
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

  // v4 : profil — absent sur v1/v2/v3, ou structurellement invalide → `null`,
  // SANS bloquer l'import. Contrairement aux tableaux ci-dessus, un profil
  // malformé ne signale pas un fichier corrompu (juste une sauvegarde plus
  // ancienne) ; la donnée précieuse reste habitudes/logs, le profil se
  // resaisit en 10 secondes dans les réglages.
  const profile = isValidProfile(raw.profile) ? raw.profile : null;

  return {
    ok: true,
    data: {
      app: 'habit-tracker',
      version: 5,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
      habits: habits as Habit[],
      habitLogs: habitLogs as HabitLog[],
      earnedBadges: earnedBadges as EarnedBadge[],
      goals: goals as Goal[],
      milestones: milestones as Milestone[],
      measurements: measurements as Measurement[],
      goalReviews: goalReviews as GoalReview[],
      challenges: challenges as Challenge[],
      profile,
    },
  };
}
