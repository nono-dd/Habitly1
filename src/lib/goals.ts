import { startOfDay, startOfWeek, addDays, parseISO, differenceInCalendarDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Goal, GoalPriority, GoalTracking, Milestone, Measurement, Habit, HabitLog } from '../db/types.ts';
import { regularity } from './regularity.ts';
import { countsTimes } from './streaks.ts';
import { unitFactor } from '../constants/measures.ts';
import { formatNumber, formatPct, logsByDate, plural, trackingOf, unitFor } from './tracking.ts';
import { dayKey } from './frequency.ts';

/**
 * PHASE 5 — calcul de progression des objectifs (cf. plan). Fonctions pures,
 * aucune dépendance React ni Dexie, testées séparément. Comme les streaks, la
 * progression n'est jamais stockée : toujours recalculée depuis les jalons/
 * mesures/logs d'habitude sous-jacents.
 */

/** Rang de tri des priorités (haute d'abord). Sert aussi de repère unique pour
 *  toute UI qui doit ordonner par priorité. */
export const PRIORITY_RANK: Record<GoalPriority, number> = { high: 0, medium: 1, low: 2 };

/** Tri stable : priorité (haute → basse) puis date de création. */
export function sortGoalsByPriority(goals: Goal[]): Goal[] {
  return [...goals].sort((a, b) => {
    const ra = PRIORITY_RANK[a.priority];
    const rb = PRIORITY_RANK[b.priority];
    if (ra !== rb) return ra - rb;
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
  });
}

/** % de jalons cochés. 0 si aucun jalon (un objectif tout juste créé ne doit pas
 *  afficher 100%, ce serait trompeur). */
export function milestoneProgress(milestones: Milestone[]): number {
  if (milestones.length === 0) return 0;
  const done = milestones.filter((m) => m.done).length;
  return reachedPct(done / milestones.length, done === milestones.length);
}

/** 100 % veut dire atteint : 99,6 % du chemin ne s'y arrondit pas. */
const reachedPct = (ratio: number, reached: boolean): number =>
  reached ? 100 : Math.min(99, Math.max(0, Math.round(ratio * 100)));

type Quantitative = Extract<GoalTracking, { type: 'QUANTITATIVE' }>;

/** La cible est-elle atteinte ou dépassée, dans le sens de l'objectif ? */
const hasReached = ({ startValue, targetValue }: Quantitative, value: number): boolean =>
  targetValue >= startValue ? value >= targetValue : value <= targetValue;

/**
 * Une valeur si loin du chemin qu'elle tient sans doute de la faute de frappe, ou de
 * l'écart noté à la place du total : « 10 » pour dix kilos perdus, de 110 à 90 kg. Sans
 * question, elle passerait pour une cible atteinte. Jamais refusée : seulement confirmée.
 * @param last dernière valeur connue ; absente au premier relevé.
 */
export function unlikelyReading({ startValue, targetValue }: Quantitative, last: number | undefined, value: number): boolean {
  if (value < 0 && startValue >= 0 && targetValue >= 0) return true;
  // Un total parti de zéro qui fond de moitié : l'ajout du jour, pas le total.
  if (startValue === 0 && targetValue > 0 && last !== undefined && value < last / 2) return true;
  // Une fois la longueur du chemin de chaque côté ; 10 % au moins, pour les petits écarts.
  const margin = Math.max(Math.abs(targetValue - startValue), Math.max(Math.abs(startValue), Math.abs(targetValue)) / 10);
  if (last !== undefined && Math.abs(value - last) <= margin) return false;
  return value < Math.min(startValue, targetValue) - margin || value > Math.max(startValue, targetValue) + margin;
}

/** Relevés du plus ancien au plus récent ; le même jour, dans l'ordre de saisie. */
export function sortMeasurements(measurements: readonly Measurement[]): Measurement[] {
  return [...measurements].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
  });
}

/** L'habitude dont dépend un objectif, s'il en a une. */
export const linkedHabitId = (goal: Goal): string | undefined =>
  goal.tracking.type === 'MILESTONES' ? undefined : goal.tracking.habitId;

/** Par combien multiplier ce que compte l'habitude pour l'ajouter à un objectif en
 *  `unit` ; `null` si elle ne compte rien de tel. */
export function feedFactor(habit: Pick<Habit, 'tracking'>, unit: string): number | null {
  const tracking = trackingOf(habit);
  return tracking.type === 'QUANTITY' ? unitFactor(tracking.unit, unit) : null;
}

/**
 * Relevés d'un objectif chiffré, ceux de l'habitude liée compris. Chaque jour noté ajoute
 * sa quantité à la valeur précédente (ou l'en retire, si l'objectif descend). Un relevé
 * écrit à la main fait foi : il fixe le total à la fin de son jour, et l'habitude repart
 * de là le lendemain. Rien n'est stocké : corriger une journée corrige l'objectif.
 */
export function goalReadings(goal: Goal, { measurements, habit, habitLogs, today }: GoalProgressContext): Measurement[] {
  const { tracking } = goal;
  if (goal.closedOn) measurements = measurements.filter(m => m.date <= goal.closedOn!);
  if (tracking.type !== 'QUANTITATIVE' || !tracking.habitId) return measurements;
  // Une source absente ne peut plus fournir de preuve de progression.
  const factor = habit ? feedFactor(habit, tracking.unit) : null;
  if (factor === null) return measurements;

  const direction = tracking.targetValue >= tracking.startValue ? 1 : -1;
  const todayKey = goal.closedOn && goal.closedOn < dayKey(today) ? goal.closedOn : dayKey(today);
  const byHand = sortMeasurements(measurements);
  const fixed = new Set(byHand.map((m) => m.date));
  const amounts = habitLogs
    .filter((l) => l.date >= goal.startDate && l.date <= todayKey && (l.value ?? 0) > 0 && !fixed.has(l.date))
    .map((l) => ({ id: l.id, goalId: goal.id, date: l.date, createdAt: l.createdAt, value: l.value! * factor * direction }));

  let total = tracking.startValue;
  const added = new Set(amounts);
  return sortMeasurements([...byHand, ...amounts]).map((m) => {
    if (!added.has(m)) {
      total = m.value;
      return m;
    }
    total += m.value;
    return { ...m, value: Math.round(total * 100) / 100 };
  });
}

/**
 * Ratio (dernière mesure − startValue) / (targetValue − startValue), clampé
 * [0,100]. La formule est symétrique : elle fonctionne aussi bien pour un
 * objectif "ascendant" (ex. épargne 0→1000) que "descendant" (ex. poids 80→70),
 * car le dénominateur et le numérateur changent de signe ensemble.
 * - Aucune mesure : 0.
 * - `targetValue === startValue` : 100 si la valeur tient la cible, 0 sinon — évite une
 *   division par zéro.
 * - "Dernière mesure" = la plus récente par `date`, puis par `createdAt` en cas
 *   d'égalité (plusieurs relevés le même jour) — jamais l'ordre d'insertion brut.
 */
export function quantitativeProgress(
  tracking: Extract<GoalTracking, { type: 'QUANTITATIVE' }>,
  measurements: Measurement[],
): number {
  if (measurements.length === 0) return 0;
  const latest = sortMeasurements(measurements)[measurements.length - 1]!;

  const { startValue, targetValue } = tracking;
  const ratio = targetValue === startValue ? 0 : (latest.value - startValue) / (targetValue - startValue);
  return reachedPct(ratio, hasReached(tracking, latest.value));
}

/**
 * Taux de complétion de l'habitude liée sur [goal.startDate, min(today,
 * goal.targetDate)] (bornes incluses) — réutilise `expectedDays`/`isDayComplete`
 * tels quels, pas de duplication de la logique de fréquence/streak.
 * `habit` peut être `undefined` (habitude archivée entre-temps) : renvoie 0 sans
 * jamais lever, à l'appelant de distinguer ce cas pour l'affichage.
 */
export function qualitativeProgress(
  bounds: Pick<Goal, 'startDate' | 'targetDate' | 'closedOn'>,
  habit: Habit | undefined,
  logs: HabitLog[],
  today: Date,
): number {
  const { done, expected } = qualitativeCount(bounds, habit, logs, today);
  return expected === 0 ? 0 : Math.round((done / expected) * 100);
}

/** Jours tenus et jours prévus derrière ce taux. */
function qualitativeCount(
  bounds: Pick<Goal, 'startDate' | 'targetDate' | 'closedOn'>,
  habit: Habit | undefined,
  logs: HabitLog[],
  today: Date,
): { done: number; expected: number } {
  if (!habit) return { done: 0, expected: 0 };
  const start = parseISO(bounds.startDate);
  const end = qualitativeEnd(bounds,today);
  const days = differenceInCalendarDays(end,start);
  if(days<=0)return {done:0,expected:0};
  return regularity(habit,logsByDate(logs),end,days);
}

function qualitativeEnd(bounds:Pick<Goal,'targetDate'|'closedOn'>,today:Date):Date {
  return parseISO([dayKey(today),dayKey(addDays(parseISO(bounds.targetDate),1)),bounds.closedOn?dayKey(addDays(parseISO(bounds.closedOn),1)):dayKey(today)].sort()[0]!);
}

export interface WeeklyQualitativePoint {
  /** yyyy-MM-dd, lundi de la semaine. */
  weekStart: string;
  /** `null` : rien n'était attendu cette semaine-là (habitude en pause). */
  pct: number | null;
}

/**
 * Points hebdomadaires du taux de complétion de l'habitude liée, sur la fenêtre
 * de l'objectif — alimente le graphique d'évolution QUALITATIVE. Une courbe
 * quotidienne serait peu lisible (`isDayComplete` est binaire, donc un signal
 * carré) ; l'agrégation par semaine lisse ça, façon `weeklyCompletion` (cf.
 * `src/lib/stats.ts`) mais bornée par l'objectif plutôt qu'une fenêtre glissante.
 */
export function qualitativeWeeklySeries(
  bounds: Pick<Goal, 'startDate' | 'targetDate' | 'closedOn'>,
  habit: Habit,
  logs: HabitLog[],
  today: Date,
): WeeklyQualitativePoint[] {
  const entries=logsByDate(logs);
  const start=parseISO(bounds.startDate);
  const end=qualitativeEnd(bounds,today);
  if(start>=end)return [];
  const points:WeeklyQualitativePoint[]=[];
  for(let week=startOfWeek(start,{weekStartsOn:1});week<end;week=addDays(week,7)) {
    const from=week<start?start:week;
    const next=addDays(week,7);
    const until=next<end?next:end;
    const r=regularity(habit,entries,until,differenceInCalendarDays(until,from));
    points.push({weekStart:dayKey(week),pct:r.pct});
  }
  return points;
}

export interface GoalProgressContext {
  milestones: Milestone[];
  measurements: Measurement[];
  habit: Habit | undefined;
  habitLogs: HabitLog[];
  today: Date;
}

/** Point d'entrée unique : dispatch selon `goal.tracking.type`. */
export function goalProgress(goal: Goal, ctx: GoalProgressContext): number {
  switch (goal.tracking.type) {
    case 'MILESTONES':
      return milestoneProgress(ctx.milestones);
    case 'QUANTITATIVE':
      return quantitativeProgress(goal.tracking, goalReadings(goal, ctx));
    case 'QUALITATIVE':
      return qualitativeProgress(goal, ctx.habit, ctx.habitLogs, ctx.today);
  }
}

/** Ce que le pourcentage résume, en clair : « 77,2 kg, cible 75 kg », « 2 étapes sur 5 ».
 *  `null` quand il n'y a rien à compter. */
export function goalFacts(goal: Goal, ctx: GoalProgressContext): string | null {
  const { tracking } = goal;
  switch (tracking.type) {
    case 'MILESTONES': {
      const total = ctx.milestones.length;
      const done = ctx.milestones.filter((m) => m.done).length;
      return total === 0 ? null : `${plural(done, 'étape')} sur ${total}`;
    }
    case 'QUANTITATIVE': {
      const { startValue, targetValue, unit } = tracking;
      const now = sortMeasurements(goalReadings(goal, ctx)).at(-1)?.value;
      const value = (n: number) => `${formatNumber(n)} ${unitFor(n, unit)}`;
      return `${now === undefined ? `Départ ${value(startValue)}` : value(now)}, cible ${value(targetValue)}`;
    }
    case 'QUALITATIVE': {
      const { done, expected } = qualitativeCount(goal, ctx.habit, ctx.habitLogs, ctx.today);
      if (!ctx.habit || expected === 0) return null;
      return countsTimes(ctx.habit)
        ? `${done} fois sur ${expected} ${expected >= 2 ? 'prévues' : 'prévue'}`
        : `${plural(done, 'jour')} sur ${expected} ${expected >= 2 ? 'prévus' : 'prévu'}`;
    }
  }
}

export interface GoalSummary {
  /** La vraie valeur, en grand : « 375 », « 81 % ». */
  value: string;
  /** Ce qu'elle mesure et la cible : « sur 1 000 pages ». */
  caption: string;
  /** Avancement exact de 0 à 1, jamais arrondi : 99,6 % n'est pas une cible atteinte. */
  ratio: number;
  /** Une marche par étape, dix au plus ; 0 quand il n'y a rien à mesurer. */
  steps: number;
  reached: boolean;
  /** Ce qui reste : « Encore 625 pages ». */
  left?: string;
}

/** Ce que montre la carte d'un objectif (cf. GoalCard). */
export function goalSummary(goal: Goal, ctx: GoalProgressContext): GoalSummary {
  const { tracking } = goal;
  switch (tracking.type) {
    case 'MILESTONES': {
      const total = ctx.milestones.length;
      const done = ctx.milestones.filter((m) => m.done).length;
      if (total === 0) return { value: '0', caption: 'étape pour l’instant', ratio: 0, steps: 0, reached: false };
      return {
        value: formatNumber(done),
        caption: `${done >= 2 ? 'étapes' : 'étape'} sur ${formatNumber(total)}`,
        ratio: done / total,
        steps: Math.min(10, total),
        reached: done === total,
        ...(done < total ? { left: `Encore ${plural(total - done, 'étape')}` } : {}),
      };
    }
    case 'QUANTITATIVE': {
      const { startValue, targetValue, unit } = tracking;
      const latest = sortMeasurements(goalReadings(goal, ctx)).at(-1)?.value;
      const now = latest ?? startValue;
      const target = `${formatNumber(targetValue)} ${unitFor(targetValue, unit)}`;
      const reached = latest !== undefined && hasReached(tracking, latest);
      return {
        value: formatNumber(now),
        caption: startValue === 0 && targetValue > 0 ? `sur ${target}` : `${unitFor(now, unit)}, cible : ${formatNumber(targetValue)}`,
        ratio: reached ? 1 : targetValue === startValue ? 0 : Math.min(1, Math.max(0, (now - startValue) / (targetValue - startValue))),
        steps: 10,
        reached,
        ...(reached ? {} : { left: `Encore ${formatNumber(Number(Math.abs(targetValue - now).toFixed(2)))} ${unitFor(Math.abs(targetValue - now), unit)}` }),
      };
    }
    case 'QUALITATIVE': {
      const { done, expected } = qualitativeCount(goal, ctx.habit, ctx.habitLogs, ctx.today);
      if (!ctx.habit || expected === 0) return { value: '—', caption: 'Rien à compter pour l’instant', ratio: 0, steps: 0, reached: false };
      return {
        value: formatPct(Math.round((done / expected) * 100)),
        caption: `${formatNumber(done)}/${formatNumber(expected)} ${countsTimes(ctx.habit) ? 'fois prévues' : expected >= 2 ? 'jours prévus' : 'jour prévu'}`,
        ratio: done / expected,
        steps: 10,
        // Un taux sans cible déclarée peut encore bouger : il n'est jamais « atteint ».
        reached: false,
      };
    }
  }
}

/** En dessous, une droite tirée dans les relevés ne serait que du bruit. */
const FORECAST_MIN_MEASUREMENTS = 3;
const FORECAST_MIN_DAYS = 14;
/** Au-delà de deux ans, annoncer un mois serait une fausse précision. */
const FORECAST_MAX_DAYS = 730;

/**
 * Quand la cible serait atteinte si le rythme des relevés continuait (droite des
 * moindres carrés), à ne pas confondre avec l'échéance, qui est une promesse.
 * `null` si les relevés sont trop peu nombreux ou trop rapprochés, si la cible est
 * déjà atteinte, ou s'ils ne vont pas vers elle : mieux vaut se taire que deviner.
 */
export function goalForecast(
  tracking: Extract<GoalTracking, { type: 'QUANTITATIVE' }>,
  measurements: Measurement[],
  today: Date,
): Date | null {
  const sorted = sortMeasurements(measurements);
  if (sorted.length < FORECAST_MIN_MEASUREMENTS) return null;
  const first = parseISO(sorted[0]!.date);
  const points = sorted.map((m) => ({ x: differenceInCalendarDays(parseISO(m.date), first), y: m.value }));
  const last = points[points.length - 1]!;
  if (last.x < FORECAST_MIN_DAYS) return null;

  const up = tracking.targetValue >= tracking.startValue;
  if (up ? last.y >= tracking.targetValue : last.y <= tracking.targetValue) return null;

  const mean = (of: (p: (typeof points)[number]) => number) =>
    points.reduce((sum, p) => sum + of(p), 0) / points.length;
  const mx = mean((p) => p.x);
  const my = mean((p) => p.y);
  const slope = mean((p) => (p.x - mx) * (p.y - my)) / mean((p) => (p.x - mx) ** 2);
  const days = (tracking.targetValue - last.y) / slope;
  if (!(days > 0) || days > FORECAST_MAX_DAYS) return null;

  const date = addDays(first, last.x + Math.round(days));
  return date.getTime() < startOfDay(today).getTime() ? null : date;
}

/** « début octobre 2026 » : une prévision n'a pas la précision d'un jour. */
export function describeForecast(date: Date): string {
  const day = date.getDate();
  const part = day <= 10 ? 'début' : day <= 20 ? 'mi' : 'fin';
  const month = format(date, 'MMMM yyyy', { locale: fr });
  return part === 'mi' ? `mi-${month}` : `${part} ${month}`;
}

/** Jours restants avant `targetDate`. Peut être négatif (dépassée) — pas de
 *  clamp, à l'appelant de décider de l'affichage "en retard" à partir du signe. */
export function daysRemaining(goal: Goal, today: Date): number {
  return differenceInCalendarDays(parseISO(goal.targetDate), startOfDay(today));
}

/** Premier jalon non fait, trié par `order` croissant. `undefined` si aucun
 *  jalon ou si tous sont faits. */
export function nextMilestone(milestones: Milestone[]): Milestone | undefined {
  return [...milestones].sort((a, b) => a.order - b.order).find((m) => !m.done);
}
