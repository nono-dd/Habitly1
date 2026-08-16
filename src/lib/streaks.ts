import { startOfDay, addDays, parseISO } from 'date-fns';
import type { Habit, HabitLog } from '../db/types.ts';
import { isHabitDueOn, dayKey } from './frequency.ts';
import { isDayComplete, logsByDate } from './tracking.ts';

/**
 * PHASE 2 — logique de streaks (cf. docs/streak-badges-spec.md).
 * Fonctions pures, sans React ni Dexie, testées séparément.
 * Les streaks ne sont JAMAIS stockés : toujours recalculés depuis les HabitLog.
 */

/** Un jour est-il « attendu » pour cette habitude ? (réutilise la fréquence). */
export function isExpectedDay(date: Date, habit: Habit): boolean {
  return isHabitDueOn(habit.frequency, date);
}

/**
 * Premier jour (yyyy-MM-dd) où l'habitude « compte » pour un taux de
 * complétion : son jour de création (heure locale), ou son plus ancien log si
 * l'historique remonte plus loin (rattrapage rétroactif via la heatmap, import).
 * Compter les jours d'avant comme « attendus » écraserait les taux des
 * habitudes récentes — l'habitude n'existait pas, elle n'a rien « manqué ».
 * (Les streaks n'en ont pas besoin : leur scan part du premier log.)
 */
export function firstCountedDay(habit: Habit, logDates?: Iterable<string>): string {
  let first = dayKey(parseISO(habit.createdAt));
  for (const d of logDates ?? []) if (d < first) first = d;
  return first;
}

/** Plus ancienne date de log (les `date` sont des clés ISO triables lexicalement). */
function earliestLogDate(logs: HabitLog[]): string {
  return logs.reduce((min, l) => (l.date < min ? l.date : min), logs[0]!.date);
}

/* ── Gel de série ──
 * Un « gel » est gagné chaque fois que la série consécutive atteint un multiple
 * de FREEZE_EARN_EVERY jours (réserve plafonnée à FREEZE_BANK_CAP — un gel gagné
 * réserve pleine est perdu). Un jour attendu manqué consomme un gel au lieu de
 * casser la série : le jour ne compte pas, mais la série survit. Comme les
 * streaks, les gels ne sont JAMAIS stockés : rejoués depuis l'historique par un
 * scan chronologique déterministe. */
export const FREEZE_EARN_EVERY = 7;
export const FREEZE_BANK_CAP = 2;

export interface StreakScan {
  current: number;
  best: number;
  /** Gels en réserve à la date `asOf`. */
  freezes: number;
  /** Jours attendus manqués sauvés par un gel (yyyy-MM-dd, chronologique). */
  frozenDays: string[];
}

/* Note d'implémentation : ne pas chercher à ne scanner qu'une FENÊTRE récente de
 * logs pour économiser la lecture. La réserve de gels se construit et se dépense
 * tout au long de l'historique : démarrer le scan au milieu la suppose vide et
 * fait casser des séries qui, en réalité, avaient été gelées. Constaté en
 * mesure : 399 j affichés pour une série réelle de 1199 j. Il n'existe pas de
 * point de reprise détectable sans rejouer le passé — l'appelant doit fournir
 * l'historique complet. */

/**
 * Scan chronologique unique du premier log à `asOf` : séries actuelle et
 * meilleure, gels gagnés/consommés. Règle clé : **`asOf` ne casse jamais le
 * streak**, même sans check-in complet à cette date (sa journée n'est pas
 * terminée) — grâce sans consommer de gel. Un jour compte s'il est « complet »
 * au sens de `isDayComplete` (présence du log pour BOOLEAN, valeur ≥ objectif
 * pour QUANTITY). Sans cache : à l'échelle perso c'est instantané et ça évite
 * toute désynchro.
 */
export function scanStreaks(habit: Habit, logs: HabitLog[], asOf: Date = new Date()): StreakScan {
  if (logs.length === 0) {
    return { current: 0, best: 0, freezes: 0, frozenDays: [] };
  }
  const logged = logsByDate(logs);
  const refTime = startOfDay(asOf).getTime();

  let current = 0;
  let best = 0;
  let freezes = 0;
  const frozenDays: string[] = [];
  let d = startOfDay(parseISO(earliestLogDate(logs)));

  while (d.getTime() <= refTime) {
    if (isExpectedDay(d, habit)) {
      if (isDayComplete(habit, logged.get(dayKey(d)))) {
        current++;
        if (current > best) best = current;
        if (current % FREEZE_EARN_EVERY === 0 && freezes < FREEZE_BANK_CAP) freezes++;
      } else if (d.getTime() < refTime) {
        // jour attendu incomplet dans le passé : un gel le sauve, sinon la série casse
        if (freezes > 0) {
          freezes--;
          frozenDays.push(dayKey(d));
        } else {
          current = 0;
        }
      }
      // sinon (jour de référence incomplet) : grâce, sans casser ni consommer
    }
    d = addDays(d, 1);
  }
  return { current, best, freezes, frozenDays };
}

/**
 * Streak actuel à la date `asOf` (par défaut aujourd'hui). Paramétrable pour
 * reconstituer « le streak au moment de tel check-in passé » (fil d'activité) —
 * le scan s'arrête à `asOf`, tout log postérieur est ignoré.
 */
export function getCurrentStreak(habit: Habit, logs: HabitLog[], asOf: Date = new Date()): number {
  return scanStreaks(habit, logs, asOf).current;
}

/** Meilleur streak historique (du premier log à `asOf`, par défaut aujourd'hui). */
export function getBestStreak(habit: Habit, logs: HabitLog[], asOf: Date = new Date()): number {
  return scanStreaks(habit, logs, asOf).best;
}

/**
 * Jours attendus manqués entre l'avant-dernier et le dernier log (pour le badge
 * comeback). On compte les jours *attendus*, pas les jours calendaires : un écart
 * vendredi → lundi sur une habitude lun/mer/ven n'est pas une pause.
 *
 * Basé sur la simple PRÉSENCE d'un log, pas sur `isDayComplete` : le comeback
 * récompense une reprise après une absence réelle, pas le fait de repasser
 * au-dessus d'un objectif un jour où on avait quand même pointé.
 */
export function missedExpectedDaysBeforeLastLog(habit: Habit, logs: HabitLog[]): number {
  if (logs.length < 2) return 0;
  const sorted = [...logs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const prev = startOfDay(parseISO(sorted[sorted.length - 2]!.date));
  const last = startOfDay(parseISO(sorted[sorted.length - 1]!.date)).getTime();

  let missed = 0;
  for (let d = addDays(prev, 1); d.getTime() < last; d = addDays(d, 1)) {
    if (isExpectedDay(d, habit)) missed++;
  }
  return missed;
}

/** Nombre de jours « complets » (cf. `isDayComplete`) — pas juste le nombre de
 *  lignes de log, pour rester cohérent avec le streak sur les habitudes QUANTITY. */
export function countCompleteDays(habit: Habit, logs: HabitLog[]): number {
  return logs.filter((l) => isDayComplete(habit, l)).length;
}

export interface HabitStats {
  current: number;
  best: number;
  total: number;
  /** Gels de série en réserve (cf. scanStreaks). */
  freezes: number;
}

/**
 * Raccourci : les métriques d'un coup (un seul scan pour séries et gels).
 * `asOf` se transmet au scan : un composant React doit y passer la date de
 * `useToday()`, sinon ses séries se calculent sur une autre date que le reste de
 * son contenu au passage de minuit — et ses tests dépendent de l'horloge réelle.
 */
export function getHabitStats(habit: Habit, logs: HabitLog[], asOf: Date = new Date()): HabitStats {
  const scan = scanStreaks(habit, logs, asOf);
  return {
    current: scan.current,
    best: scan.best,
    total: countCompleteDays(habit, logs),
    freezes: scan.freezes,
  };
}
