import { duplicateDays, validDay, validTask } from './tasks.ts';
import type { Task } from '../db/types.ts';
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
  version: 5 | 6;
  tasks?: Task[];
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
  tasks?: Task[],
): BackupFile {
  return {
    app: 'habit-tracker',
    version: tasks ? 6 : 5,
    ...(tasks ? { tasks } : {}),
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

const isDayKey = validDay;

function isValidFrequency(f: unknown): boolean {
  if (!isRecord(f)) return false;
  if (f.type === 'DAILY') return true;
  if (f.type === 'TIMES_PER_WEEK') {
    return Number.isInteger(f.times) && (f.times as number) >= 1 && (f.times as number) <= 7;
  }
  if (f.type === 'TIMES_PER_MONTH') {
    return Number.isInteger(f.times) && (f.times as number) >= 1 && (f.times as number) <= 31;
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
  if (t.type === 'QUANTITY') return typeof t.unit === 'string' && typeof t.target === 'number' && Number.isFinite(t.target) && t.target > 0 &&
    (t.intervals === undefined || (isRecord(t.intervals) && [t.intervals.work, t.intervals.rest].every((n) => Number.isSafeInteger(n) && (n as number) > 0)));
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
export function isValidHabit(h: unknown): boolean {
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
    (h.trackingVersions === undefined || (Array.isArray(h.trackingVersions) && h.trackingVersions.every((v,i,a) => isRecord(v) && validDay(v.from) && (i === 0 || a[i-1].from < v.from) && v.tracking !== undefined && isValidTracking(v.tracking)))) &&
    isValidPauses(h.archivePeriods) && (h.archivedFrom === undefined || validDay(h.archivedFrom)) &&
    (h.timerDays === undefined || (isRecord(h.timerDays) && Object.entries(h.timerDays).every(([k,v]) => validDay(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0))) &&
    (h.moment === undefined || (typeof h.moment === 'string' && ['morning', 'afternoon', 'evening', 'any'].includes(h.moment))) &&
    isValidTracking(h.tracking)
  );
}
export function isValidLog(l: unknown): boolean {
  return (
    isRecord(l) && typeof l.id === 'string' && typeof l.habitId === 'string' && validDay(l.date) &&
    (l.value === undefined || (typeof l.value === 'number' && Number.isFinite(l.value) && l.value >= 0)) &&
    (l.target === undefined || (typeof l.target === 'number' && Number.isFinite(l.target) && l.target >= 0)) &&
    (l.checkedItems === undefined || (Array.isArray(l.checkedItems) && l.checkedItems.every(i => typeof i === 'string')))
  );
}
function isValidBadge(b: unknown): boolean {
  return isRecord(b) && typeof b.id === 'string' && typeof b.badgeType === 'string';
}
function isValidGoal(g: unknown): boolean {
  if (!isRecord(g) || typeof g.id !== 'string' || typeof g.title !== 'string' || !isRecord(g.tracking) ||
    !validDay(g.startDate) || !validDay(g.targetDate) || !isDateString(g.createdAt) ||
    !['active', 'completed', 'abandoned'].includes(String(g.status)) || !['low', 'medium', 'high'].includes(String(g.priority)) ||
    (g.closedOn !== undefined && !validDay(g.closedOn))) return false;
  const t = g.tracking;
  return (t.type === 'MILESTONES' || t.type === 'QUALITATIVE' ||
    (t.type === 'QUANTITATIVE' && typeof t.unit === 'string' && Number.isFinite(t.startValue) && Number.isFinite(t.targetValue))) &&
    (t.habitId === undefined || typeof t.habitId === 'string');
}
function isValidMilestone(m: unknown): boolean {
  return (
    isRecord(m) && typeof m.id === 'string' && typeof m.goalId === 'string' && typeof m.title === 'string'
  );
}
function isValidMeasurement(m: unknown): boolean {
  return (
    isRecord(m) && typeof m.id === 'string' && typeof m.goalId === 'string' && Number.isFinite(m.value) && validDay(m.date)
  );
}
function isValidGoalReview(r: unknown): boolean {
  return (
    isRecord(r) && typeof r.id === 'string' && typeof r.goalId === 'string' && isDateString(r.date)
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
  if (duplicateDays(habitLogs)) return { ok: false, error: 'Plusieurs suivis pour la même habitude et la même date. Import annulé.' };
  const tasks = raw.tasks;
  if ((raw.version === 6 || tasks !== undefined) && (!Array.isArray(tasks) || !tasks.every(validTask) || new Set(tasks.map(t => t.id)).size !== tasks.length)) {
    return { ok: false, error: 'Liste de tâches invalide ou dupliquée.' };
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

  // Ne pas « réparer » une sauvegarde en jetant des lignes : signaler le défaut
  // avant toute écriture, afin que le fichier d'origine reste récupérable.
  if ([habits, habitLogs, earnedBadges, goals, milestones, measurements, goalReviews, challenges].some(rows =>
    new Set(rows.map(r => r.id)).size !== rows.length)) {
    return { ok: false, error: 'Identifiants en double dans la sauvegarde. Import annulé.' };
  }
  const habitIds = new Set(habits.map(h => h.id));
  const goalIds = new Set(goals.map(g => g.id));
  if (habitLogs.some(l => !habitIds.has(l.habitId)) || challenges.some(c => !habitIds.has(c.habitId)) ||
    earnedBadges.some(b => b.habitId !== undefined && !habitIds.has(b.habitId)) ||
    goals.some(g => g.tracking.type !== 'MILESTONES' && g.tracking.habitId !== undefined && !habitIds.has(g.tracking.habitId)) ||
    [...milestones, ...measurements, ...goalReviews].some(r => !goalIds.has(r.goalId))) {
    return { ok: false, error: 'Des données font référence à une habitude ou un objectif absent. Import annulé.' };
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
      version: Array.isArray(tasks) ? 6 : 5,
      ...(Array.isArray(tasks) ? { tasks } : {}),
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
