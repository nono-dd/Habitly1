import type { Habit, HabitLog, TrackingType } from '../db/types.ts';

/**
 * Logique pure du suivi quantitatif / chronomètre. Aucune dépendance React ni
 * Dexie — testable séparément (cf. conventions CLAUDE.md).
 */

/** Fréquence non définie sur d'anciennes habitudes (avant l'ajout de ce champ) :
 *  on retombe sur BOOLEAN, le comportement historique. */
export function trackingOf(habit: Habit): Habit['tracking'] {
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

/**
 * Un jour compte-t-il pour le streak ? Seule source de vérité pour cette
 * question — utilisée par streaks.ts, heatmap, stats et badges.
 * - BOOLEAN             : le log existe.
 * - QUANTITY / CHECKLIST : le log existe ET son avancement atteint la cible
 *   qui faisait foi ce jour-là.
 */
export function isDayComplete(habit: Habit, log: HabitLog | undefined): boolean {
  if (!log) return false;
  const tracking = trackingOf(habit);
  if (tracking.type === 'BOOLEAN') return true;
  const target = targetOf(tracking, log);
  // Cible nulle (checklist vidée de ses étapes) : rien à atteindre, la présence
  // du log suffit. Sans ce garde-fou, `0 >= 0` passerait mais un log à `value`
  // absente serait jugé sur une division de sens douteux plus loin.
  if (target <= 0) return true;
  return (log.value ?? 0) >= target;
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

/**
 * Formate un nombre à la française : séparateur de milliers et virgule
 * décimale, arrondi à deux décimales (« 10 000 », « 1,5 »). Seule source de
 * vérité de l'affichage des nombres de suivi — sans elle, « 10000 pas » se lit
 * mal d'un coup d'œil, ce qui est pourtant le geste que l'app demande chaque jour.
 *
 * L'espace produite est normalisée en insécable ordinaire : selon sa version
 * d'ICU, `toLocaleString('fr-FR')` rend tantôt une espace fine insécable
 * (U+202F), tantôt une insécable ordinaire (U+00A0). Sans cette normalisation,
 * la sortie dépendrait de la version de Node — et les tests avec elle.
 */
export function formatNumber(value: number): string {
  return value
    .toLocaleString('fr-FR', { maximumFractionDigits: 2 })
    .replace(/\u202F/g, NBSP);
}

/** Formate une valeur quantitative pour l'affichage, ex. « 1,5 L », « 30 pages ». */
export function formatValue(habit: Habit, value: number): string {
  const tracking = trackingOf(habit);
  if (tracking.type !== 'QUANTITY') return String(value);
  return `${formatNumber(value)} ${tracking.unit}`;
}

/** Décrit un suivi SANS valeur du jour, ex. « Chrono 10 min », « 2 L par jour »,
 *  `null` pour BOOLEAN (« fait / pas fait » n'apporte rien à côté de la
 *  fréquence). Sert à présenter un suivi qui n'a pas encore de log — un modèle
 *  d'habitude dans la galerie, là où `formatProgress` suppose une valeur. */
export function describeTracking(tracking: TrackingType): string | null {
  if (tracking.type === 'CHECKLIST') {
    const n = tracking.items.length;
    return `${formatNumber(n)} étape${n > 1 ? 's' : ''}`;
  }
  if (tracking.type !== 'QUANTITY') return null;
  const target = formatNumber(tracking.target);
  return tracking.inputMode === 'timer'
    ? `Chrono ${target} ${tracking.unit}`
    : `${target} ${tracking.unit} par jour`;
}

/** Résumé « valeur / objectif », ex. « 1,5 / 2 L », « 2 / 3 étapes ». */
export function formatProgress(habit: Habit, value: number): string {
  const tracking = trackingOf(habit);
  if (tracking.type === 'CHECKLIST') {
    const n = tracking.items.length;
    return `${formatNumber(value)} / ${formatNumber(n)} étape${n > 1 ? 's' : ''}`;
  }
  if (tracking.type !== 'QUANTITY') return '';
  return `${formatNumber(value)} / ${formatNumber(tracking.target)} ${tracking.unit}`;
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
