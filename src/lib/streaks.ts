import { startOfDay, startOfWeek, addDays, parseISO, getISODay } from 'date-fns';
import type { Frequency, Habit, HabitLog } from '../db/types.ts';
import { isHabitDueOn, dayKey } from './frequency.ts';
import { pauseOn } from './pauses.ts';
import { isDayComplete, logsByDate } from './tracking.ts';

/**
 * PHASE 2 — logique de streaks (cf. docs/streak-badges-spec.md).
 * Fonctions pures, sans React ni Dexie, testées séparément.
 * Les streaks ne sont JAMAIS stockés : toujours recalculés depuis les HabitLog.
 */

/** Fréquence en vigueur ce jour-là (cf. `Habit.frequencyHistory`), et premier jour
 *  où elle s'est appliquée — absent si c'est la fréquence d'origine. */
function frequencyInForce(date: Date, habit: Habit): { frequency: Frequency; since?: string } {
  const history = habit.frequencyHistory;
  if (!history?.length) return { frequency: habit.frequency };
  const key = dayKey(date);
  const index = history.findIndex((h) => key < h.until); // du plus ancien au plus récent
  if (index === 0) return { frequency: history[0]!.frequency };
  if (index === -1) return { frequency: habit.frequency, since: history.at(-1)!.until };
  return { frequency: history[index]!.frequency, since: history[index - 1]!.until };
}

export function frequencyOn(date: Date, habit: Habit): Frequency {
  return frequencyInForce(date, habit).frequency;
}

/** Ce jour fait-il partie du rythme de l'habitude, en pause ou non ? */
export function isScheduledDay(date: Date, habit: Habit): boolean {
  return isHabitDueOn(frequencyOn(date, habit), date);
}

/** `dayKey` coûte cher à l'échelle d'un historique : on ne le calcule que s'il y a
 *  une pause à chercher. */
function isPaused(date: Date, habit: Habit): boolean {
  return !!habit.pauses?.length && pauseOn(habit, dayKey(date)) !== undefined;
}

/** Peut-on faire l'habitude ce jour-là ? Un jour ouvert n'est pas forcément
 *  attendu : voir `expectedDays`. */
export function isOpenDay(date: Date, habit: Habit): boolean {
  return isScheduledDay(date, habit) && !isPaused(date, habit);
}

type LogsByDate = ReadonlyMap<string, HabitLog>;

const mondayOf = (date: Date) => startOfWeek(date, { weekStartsOn: 1 });

/** La semaine de `date` : son lundi, ses jours complets (lundi en tête), et si une
 *  pause l'entame. */
function readWeek(habit: Habit, byDate: LogsByDate | undefined, date: Date) {
  const monday = mondayOf(date);
  return {
    start: monday.getTime(),
    end: addDays(monday, 7).getTime(),
    mondayKey: dayKey(monday),
    complete: [0, 1, 2, 3, 4, 5, 6].map((i) =>
      isDayComplete(habit, byDate?.get(dayKey(addDays(monday, i)))),
    ),
    hasPause: [0, 1, 2, 3, 4, 5, 6].some((i) => isPaused(addDays(monday, i), habit)),
  };
}

const count = (days: boolean[]) => days.filter(Boolean).length;

/** Où en est la semaine de `date`, pour une habitude « N fois par semaine » ;
 *  `null` pour les autres. `done` peut dépasser `times`. */
export function weekCount(
  habit: Habit,
  byDate: LogsByDate | undefined,
  date: Date,
): { done: number; times: number } | null {
  const frequency = frequencyOn(date, habit);
  if (frequency.type !== 'TIMES_PER_WEEK') return null;
  return { done: count(readWeek(habit, byDate, date).complete), times: frequency.times };
}

/** « 2 / 3 cette semaine » ; `null` si l'habitude a des jours prévus, ou si elle
 *  est en pause ce jour-là. */
export function describeWeek(
  habit: Habit,
  byDate: LogsByDate | undefined,
  date: Date,
  today: Date,
): string | null {
  const week = weekCount(habit, byDate, date);
  if (!week || isPaused(date, habit)) return null;
  const current = dayKey(mondayOf(date)) === dayKey(mondayOf(today));
  return `${week.done} / ${week.times} cette semaine${current ? '' : '-là'}`;
}

/**
 * Quels jours sont « attendus » pour cette habitude ? Rend le test à appliquer à
 * chaque jour, jugé avec la fréquence en vigueur ce jour-là.
 *
 * « N fois par semaine » n'a pas de jour prévu d'avance. Un jour y est attendu :
 *   - s'il est fait, tant que les N séances ne sont pas atteintes ;
 *   - ou s'il a laissé passer la dernière chance : il ne restait plus assez de
 *     jours jusqu'au dimanche pour s'en passer.
 * Une semaine entière compte donc exactement N jours attendus, et ceux qui
 * manquent tombent le jour où ils sont devenus irrattrapables. Séries, gels,
 * taux et badges n'ont rien d'autre à savoir de ce rythme.
 *
 * Une semaine prise en route (création, changement de rythme) ne réclame rien :
 * demander 3 séances à une habitude née le samedi serait la condamner d'office.
 *
 * Un jour en pause (cf. lib/pauses) n'est jamais attendu, sauf s'il est fait quand
 * même : une séance tenue compte toujours. Une semaine « N fois » touchée par une
 * pause ne réclame rien non plus : ses manques tombant en fin de semaine, les
 * compter sur les jours restants ferait surgir après coup un oubli AVANT la pause.
 *
 * `byDate` doit contenir tous les logs de l'habitude sur la période jugée.
 */
export function expectedDays(habit: Habit, byDate: LogsByDate | undefined): (date: Date) => boolean {
  /** Dernière semaine lue : les jours se suivent, la relire à chacun triplait le
   *  coût du scan (mesuré sur 1 200 jours). */
  let week: ReturnType<typeof readWeek> | undefined;
  let first: string | undefined;

  return (date) => {
    const { frequency, since } = frequencyInForce(date, habit);
    if (frequency.type !== 'TIMES_PER_WEEK') {
      if (!isHabitDueOn(frequency, date)) return false;
      return !isPaused(date, habit) || isDayComplete(habit, byDate?.get(dayKey(date)));
    }

    const time = date.getTime();
    if (!week || time < week.start || time >= week.end) week = readWeek(habit, byDate, date);

    const weekday = getISODay(date); // 1 = lundi … 7 = dimanche
    const before = count(week.complete.slice(0, weekday - 1));
    if (before >= frequency.times) return false; // semaine déjà tenue : le reste est du bonus
    if (week.complete[weekday - 1]) return true;
    if (week.hasPause) return false;
    first ??= firstCountedDay(habit, byDate?.keys());
    if ((since ?? first) > week.mondayKey) return false;
    return frequency.times - before > 7 - weekday;
  };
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
  const isExpected = expectedDays(habit, logged);
  let d = startOfDay(parseISO(earliestLogDate(logs)));

  while (d.getTime() <= refTime) {
    if (isExpected(d)) {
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

  const isExpected = expectedDays(habit, logsByDate(logs));
  let missed = 0;
  for (let d = addDays(prev, 1); d.getTime() < last; d = addDays(d, 1)) {
    if (isExpected(d)) missed++;
  }
  return missed;
}

/** Nombre de jours « complets » (cf. `isDayComplete`) — pas juste le nombre de
 *  lignes de log, pour rester cohérent avec le streak sur les habitudes QUANTITY. */
export function countCompleteDays(habit: Habit, logs: HabitLog[]): number {
  return logs.filter((l) => isDayComplete(habit, l)).length;
}

/** Unité de la série : sans jour prévu, on compte des fois et non des jours. */
export function streakUnit(habit: Habit, streak: number): string {
  if (habit.frequency.type === 'TIMES_PER_WEEK') return 'fois';
  return streak > 1 ? 'jours' : 'jour';
}

/** Fenêtre du relevé : assez longue pour qu'un oubli n'y pèse qu'un oubli. */
export const RECORD_WINDOW = 14;

export interface RecentRecord {
  done: number;
  expected: number;
}

/**
 * Ce qui a été tenu sur les derniers jours attendus. Remplace le compteur quand la
 * série vient de casser : « 0 » efface des semaines de travail, « 13 sur 14 » dit la
 * même chose sans mentir. Aujourd'hui n'entre dans le compte que s'il est fait.
 * `null` quand il n'y a pas encore de quoi parler.
 */
export function recentRecord(habit: Habit, logs: HabitLog[], asOf: Date = new Date()): RecentRecord | null {
  if (logs.length === 0) return null;
  const byDate = logsByDate(logs);
  const isExpected = expectedDays(habit, byDate);
  const first = firstCountedDay(habit, byDate.keys());
  const today = startOfDay(asOf);

  let done = 0;
  let expected = 0;
  for (let d = today; expected < RECORD_WINDOW && dayKey(d) >= first; d = addDays(d, -1)) {
    if (!isExpected(d)) continue;
    const complete = isDayComplete(habit, byDate.get(dayKey(d)));
    if (!complete && d.getTime() === today.getTime()) continue;
    expected++;
    if (complete) done++;
  }
  return done > 0 && expected >= 3 ? { done, expected } : null;
}

/** « 13 jours sur les 14 derniers prévus ». */
export function describeRecord(habit: Habit, { done, expected }: RecentRecord): string {
  return habit.frequency.type === 'TIMES_PER_WEEK'
    ? `${done} fois sur les ${expected} dernières prévues`
    : `${done} ${streakUnit(habit, done)} sur les ${expected} derniers prévus`;
}

export interface HabitStats {
  current: number;
  best: number;
  total: number;
  /** Gels de série en réserve (cf. scanStreaks). */
  freezes: number;
  /** Jours sauvés par un gel (cf. scanStreaks). */
  frozenDays: string[];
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
    frozenDays: scan.frozenDays,
  };
}
