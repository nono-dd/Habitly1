import { trackingOn } from './versions.ts';
import type { Habit, HabitLog, TrackingType } from '../db/types.ts';

/**
 * Logique pure du suivi quantitatif / chronomètre. Aucune dépendance React ni
 * Dexie — testable séparément (cf. conventions CLAUDE.md).
 */

/** Fréquence non définie sur d'anciennes habitudes (avant l'ajout de ce champ) :
 *  on retombe sur BOOLEAN, le comportement historique. */
export function trackingOf(habit: Pick<Habit, 'tracking'>): Habit['tracking'] {
  return habit.tracking ?? { type: 'BOOLEAN' };
}

/** Cible COURANTE d'un suivi : l'objectif pour QUANTITY, le nombre d'étapes pour
 *  CHECKLIST, 0 pour BOOLEAN (qui n'en a pas). Sert à l'affichage et à
 *  l'estampillage des nouveaux check-ins — pour juger un jour PASSÉ, c'est
 *  `targetOf` qui fait foi. */
export function currentTarget(tracking: TrackingType): number {
  if (tracking.type === 'QUANTITY') return tracking.target;
  if (tracking.type === 'CHECKLIST') return tracking.items.length;
  return 0;
}

/**
 * Cible qui fait foi pour UN jour : celle figée sur le check-in ce jour-là si
 * elle existe, sinon la cible courante de l'habitude.
 *
 * C'est ce repli qui rend le changement rétrocompatible sans migration : un
 * check-in écrit avant l'existence de `HabitLog.target` continue d'être jugé
 * comme avant. Les nouveaux, eux, gardent leur verdict même si l'objectif de
 * l'habitude change ensuite (cf. `HabitLog.target`).
 */
export function targetOf(tracking: TrackingType, log: HabitLog | undefined): number {
  return log?.target ?? currentTarget(tracking);
}

/** Ce jour porte-t-il autre chose qu'une note ? Une note seule s'enregistre à zéro (cf.
 *  `withNote`) : écrire pourquoi on n'a pas fait n'est pas avoir fait. */
export const hasProgress = (log: Pick<HabitLog, 'value'>): boolean => log.value !== 0;

/**
 * Un jour compte-t-il pour le streak ? Seule source de vérité pour cette
 * question — utilisée par streaks.ts, heatmap, stats et badges.
 * - BOOLEAN             : le log existe, et ne porte pas qu'une note.
 * - QUANTITY / CHECKLIST : le log existe ET son avancement atteint la cible
 *   qui faisait foi ce jour-là.
 */
export function isDayComplete(habit: Habit, log: HabitLog | undefined): boolean {
  if (!log) return false;
  // Une valeur explicitement nulle (y compris une note seule) ne valide jamais le jour.
  if (log.value !== undefined && (!Number.isFinite(log.value) || log.value <= 0)) return false;
  // La cible historique prime MEME si le mode actuel est BOOLEAN. Le marqueur 0
  // correspond aux anciens check-ins booleens figes lors d'un changement de mode.
  if (log.target !== undefined) {
    if (!Number.isFinite(log.target) || log.target < 0) return false;
    return log.target === 0 || (log.value ?? 0) >= log.target;
  }
  if (typeof log.legacyComplete === 'boolean') return log.legacyComplete;
  const tracking = trackingOn(habit, log.date);
  if (tracking.type === 'BOOLEAN') return hasProgress(log);
  // Repli historique temporaire pour les anciens logs sans cible connue (P-07
  // sera traite avec le versionnement). Une routine vide n'est jamais reussie.
  const target = currentTarget(tracking);
  return Number.isFinite(target) && target > 0 && (log.value ?? 0) >= target;
}

/** Index les logs d'UNE habitude par jour (`yyyy-MM-dd`), pour un accès O(1) dans
 *  les boucles — même carte reconstruite à l'identique par streaks/heatmap/goals/
 *  challenges/plusieurs écrans avant d'être extraite ici. */
export function logsByDate(logs: HabitLog[]): Map<string, HabitLog> {
  return new Map(logs.map((l) => [l.date, l]));
}

/** Espace insécable ordinaire (U+00A0) — séparateur de milliers retenu, cf.
 *  `formatNumber`. Insécable et non ordinaire : « 10 » ne doit jamais se
 *  retrouver en fin de ligne, séparé de « 000 ». */
export const NBSP = '\u00A0';

/** Préparé une fois : `toLocaleString` le reconstruit à chaque appel, soit l'essentiel du
 *  temps passé à dessiner certains écrans. */
const NUMBER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

/**
 * Formate un nombre à la française : séparateur de milliers et virgule
 * décimale, arrondi à deux décimales (« 10 000 », « 1,5 »). Seule source de
 * vérité de l'affichage des nombres de suivi — sans elle, « 10000 pas » se lit
 * mal d'un coup d'œil, ce qui est pourtant le geste que l'app demande chaque jour.
 *
 * L'espace produite est normalisée en insécable ordinaire : selon sa version
 * d'ICU, `Intl` rend tantôt une espace fine insécable
 * (U+202F), tantôt une insécable ordinaire (U+00A0). Sans cette normalisation,
 * la sortie dépendrait de la version de Node — et les tests avec elle.
 */
export function formatNumber(value: number): string {
  return NUMBER.format(value).replace(/\u202F/g, NBSP);
}

/** « 78 % », toujours avec son espace insécable : un seul format dans toute l'app. */
export const formatPct = (n: number): string => `${formatNumber(n)}${NBSP}%`;

/** « 1 jour », « 2 jours » : le français ne met le pluriel qu'à partir de deux. */
export const plural = (n: number, word: string): string =>
  `${formatNumber(n)} ${word}${Math.abs(n) >= 2 ? 's' : ''}`;

/** Unités dont le « s » est bien un pluriel ; « pas », « fois » ou une unité écrite à
 *  la main restent telles quelles. */
const PLURAL_UNITS = /^(?:verres|pages|livres|pompes|squats|abdos|portions|longueurs|mots)$/i;

/** L'unité accordée au nombre qui la précède : « 1 page », « 2 pages ». */
export const unitFor = (value: number, unit: string): string =>
  Math.abs(value) < 2 && PLURAL_UNITS.test(unit) ? unit.slice(0, -1) : unit;

/** Formate une valeur quantitative pour l'affichage, ex. « 1,5 L », « 30 pages ». */
export function formatValue(habit: Habit, value: number): string {
  const tracking = trackingOf(habit);
  if (tracking.type !== 'QUANTITY') return String(value);
  return `${formatNumber(value)} ${unitFor(value, tracking.unit)}`;
}

/** Résumé « valeur / objectif », ex. « 1,5 / 2 L », « 2 / 3 étapes ». */
export function formatProgress(habit: Habit, value: number): string {
  const tracking = trackingOf(habit);
  if (tracking.type === 'CHECKLIST') {
    const n = tracking.items.length;
    return `${formatNumber(value)} / ${plural(n, 'étape')}`;
  }
  if (tracking.type !== 'QUANTITY') return '';
  return `${formatNumber(value)} / ${formatNumber(tracking.target)} ${unitFor(tracking.target, tracking.unit)}`;
}

/**
 * Check-in d'un jour après CORRECTION de son total (remplacement, là où une
 * saisie cumule), ou `null` s'il n'a plus lieu d'être : ramené à zéro, il ne
 * reste que pour porter une note.
 *
 * La cible figée du jour est conservée — corriger une valeur ne change pas la
 * règle, y compris si la valeur est ramenée à zéro (un zéro explicite ne valide jamais le jour).
 */
export function correctQuantity(
  entry: Pick<HabitLog, 'value' | 'target' | 'note'> | undefined,
  value: number,
  tracking: TrackingType | undefined,
): { value: number; target?: number; note?: string } | null {
  if (value <= 0 && !entry?.note) return null;
  const frozen = entry?.target;
  const target = frozen ?? (tracking && currentTarget(tracking));
  return {
    value,
    ...(target !== undefined ? { target } : {}),
    ...(entry?.note ? { note: entry.note } : {}),
  };
}

type DayEntry = Partial<Omit<HabitLog, 'id' | 'habitId' | 'date'>>;

/**
 * Un jour, sa note changée. Sans rien d'autre à porter, il est créé à zéro ; la note
 * vidée, il n'a plus lieu d'être (`null`). La cible n'est jamais nulle : elle ferait
 * passer le jour pour fait le jour où l'habitude deviendrait chiffrée.
 */
export function withNote<T extends DayEntry>(
  entry: T | undefined,
  note: string,
  tracking: TrackingType | undefined,
): (T & { note: string }) | { value: 0; target: number; note: string } | null {
  if (entry && (note || hasProgress(entry))) return { ...entry, note };
  if (!note || !tracking) return null;
  return { value: 0, target: Math.max(1, currentTarget(tracking)), note };
}

/** Coche un jour « fait / pas fait » : il cesse d'être une simple note, et la garde. */
export function checked<T extends DayEntry>(entry: T): Omit<T, 'value' | 'target'> {
  const { value: _value, target: _target, ...rest } = entry;
  return rest;
}

/** Décoche un jour « fait / pas fait ». Sa note reste ; sans note, il disparaît (`null`). */
export function unchecked<T extends DayEntry>(entry: T): (T & { value: 0; target: 1 }) | null {
  return entry.note ? { ...entry, value: 0, target: 1 } : null;
}

/** Unités qui se comptent par fractions ; les autres (pages, verres, pas…) vont
 *  par unités entières. */
const FRACTIONAL_UNITS = new Set(['l', 'km', 'kg', 'h', 'm']);

/**
 * Trois ajouts rapides (environ un huitième, un quart et la moitié de
 * l'objectif), arrondis à des nombres qu'on dirait à voix haute : 0,25 / 0,5 / 1
 * pour 2 L, 2 / 5 / 10 pour 20 pages.
 */
export function quickAmounts(target: number, unit: string): number[] {
  const whole = !FRACTIONAL_UNITS.has(unit.trim().toLowerCase());
  const steps = whole ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const amounts = [target / 8, target / 4, target / 2].map((raw) => {
    const x = whole ? Math.max(1, raw) : raw;
    const scale = 10 ** Math.floor(Math.log10(x));
    const step = steps.reduce((a, b) => (Math.abs(b - x / scale) < Math.abs(a - x / scale) ? b : a));
    return Number((step * scale).toPrecision(3));
  });
  return [...new Set(amounts)].filter((a) => a > 0 && a <= target);
}

/** Avancement du jour en % (0-100) — QUANTITY et CHECKLIST, 0 pour BOOLEAN.
 *  Alimente les anneaux de progression, qui affichaient jusqu'ici leur propre
 *  calcul dupliqué sur trois écrans. Borné à 100 : un dépassement d'objectif
 *  remplit l'anneau, il ne le déborde pas. */
export function progressPct(tracking: TrackingType, value: number | undefined): number {
  const target = currentTarget(tracking);
  if (tracking.type === 'BOOLEAN' || target <= 0) return 0;
  return Math.min(100, Math.round(((value ?? 0) / target) * 100));
}

/** « 07:05 », « 75:00 ». */
export function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/* ── Chronomètre ──
 * L'objectif d'un chrono se définit en minutes (`unit: 'min'`) OU en secondes
 * (`unit: 's'`) : même mécanique, seule l'échelle change. Les deux helpers
 * ci-dessous sont la seule source de vérité de cette conversion. */

/** Durée cible d'un chronomètre en millisecondes. */
export function timerTargetMs(tracking: Extract<TrackingType, { type: 'QUANTITY' }>): number {
  return tracking.target * (tracking.unit === 's' ? 1_000 : 60_000);
}

/** Convertit des millisecondes écoulées en valeur à cumuler, dans l'unité du
 *  chrono ('s' ou 'min'), arrondie. */
export function elapsedValueFromMs(unit: string, ms: number): number {
  return Math.round(unit === 's' ? ms / 1_000 : ms / 60_000);
}

/** Valeur à cumuler à l'arrêt du chrono, dans l'unité de l'habitude ('s' ou
 *  'min'), arrondie ; 0 mini pour éviter tout négatif lié à l'horloge locale. */
export function computeElapsedValue(unit: string, startedAt: string, now: Date): number {
  const ms = Math.max(0, now.getTime() - new Date(startedAt).getTime());
  return elapsedValueFromMs(unit, ms);
}

/** État courant d'un chronomètre (cf. `Habit.timerAccumulatedMs`). */
export type TimerState = 'idle' | 'running' | 'paused';

/** Ce que le chronomètre a besoin de savoir d'une habitude — volontairement
 *  restreint aux deux champs d'état, pour rester utilisable avec l'habitude
 *  privée (dont le reste est chiffré) comme avec une habitude publique. */
export type TimerFields = Pick<Habit, 'activeTimerStartedAt' | 'timerAccumulatedMs'>;

/**
 * C'est la PRÉSENCE de la banque qui signale la pause, jamais sa valeur : mettre
 * en pause aussitôt après avoir démarré met 0 ms de côté, et un test `> 0` ferait
 * alors passer ce chrono pour un chrono au repos — bouton « Reprendre » disparu,
 * temps couru perdu. Un chrono au repos n'a pas de banque du tout (le champ est
 * retiré au démarrage, à l'arrêt et à l'annulation).
 */
export function timerState(habit: TimerFields): TimerState {
  if (habit.activeTimerStartedAt) return 'running';
  return habit.timerAccumulatedMs !== undefined ? 'paused' : 'idle';
}

/**
 * Ce qu'un chronomètre doit enregistrer à son arrêt : la valeur, et l'instant
 * auquel la rattacher.
 *
 * Un chrono s'arrête de lui-même à l'objectif, mais seulement si l'app est
 * ouverte. Rouverte des heures plus tard, elle ne constate le dépassement
 * qu'alors : on enregistre ce qu'aurait donné l'arrêt automatique (l'objectif,
 * le jour où il a été atteint), pas les heures d'app fermée.
 */
export function timerResult(
  timer: TimerFields,
  tracking: TrackingType,
  now: Date,
): { value: number; at: Date } {
  const elapsed = timerElapsedMs(timer, now);
  if (tracking.type !== 'QUANTITY') return { value: elapsedValueFromMs('min', elapsed), at: now };
  const excess =
    tracking.inputMode === 'timer' ? Math.max(0, elapsed - timerTargetMs(tracking)) : 0;
  return {
    value: elapsedValueFromMs(tracking.unit, elapsed - excess),
    // En pause, le temps ne court plus : rien ne dit quand elle a commencé.
    at: timer.activeTimerStartedAt ? new Date(now.getTime() - excess) : now,
  };
}

/**
 * Millisecondes totales écoulées d'un chronomètre : le temps mis en banque par
 * les pauses précédentes, PLUS le segment en cours s'il tourne.
 *
 * Seule source de vérité de ce calcul — l'affichage, l'arrêt automatique et
 * l'enregistrement de la valeur doivent tous compter la même chose, sans quoi un
 * chrono mis en pause s'arrêterait trop tôt ou enregistrerait moins que ce que
 * l'utilisateur a vu défiler.
 */
export function timerElapsedMs(habit: TimerFields, now: Date): number {
  const banked = habit.timerAccumulatedMs ?? 0;
  if (!habit.activeTimerStartedAt) return banked;
  // 0 mini : une horloge locale qui recule ne doit pas retrancher du temps déjà
  // acquis (cf. `computeElapsedValue`).
  const segment = Math.max(0, now.getTime() - new Date(habit.activeTimerStartedAt).getTime());
  return banked + segment;
}
