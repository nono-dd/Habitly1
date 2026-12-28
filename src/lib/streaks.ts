import { evaluateQuota } from './quotaEvaluation.ts';
import { archivedOn, knownTracking } from './versions.ts';
import { startOfDay, startOfMonth, startOfWeek, addDays, parseISO } from 'date-fns';
import type { Frequency, Habit, HabitLog } from '../db/types.ts';
import { isHabitDueOn, dayKey, nextDueDate, quotaOf, type Quota } from './frequency.ts';
import { pauseOn } from './pauses.ts';
import { hasProgress, isDayComplete, logsByDate } from './tracking.ts';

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

/** Ce jour vient-il après la date de fin ? */
export function isOver(date: Date, habit: Pick<Habit, 'endDate'>): boolean {
  return habit.endDate !== undefined && dayKey(date) > habit.endDate;
}

/** Prochaine date prévue après `date`, ou `null` si l'habitude se termine avant. */
export function nextTime(date: Date, habit: Habit): Date | null {
  const next = nextDueDate(habit.frequency, addDays(date, 1));
  return next && !isOver(next, habit) ? next : null;
}

/** Ce jour fait-il partie du rythme de l'habitude, en pause ou non ? */
export function isScheduledDay(date: Date, habit: Habit): boolean {
  return isHabitDueOn(frequencyOn(date, habit), date) && !isOver(date, habit) && !archivedOn(habit, dayKey(date));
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

type Entries = ReadonlyMap<string, HabitLog> | undefined;
export function historicalResult(h: Habit, entry: HabitLog | undefined): boolean | null {
  if (!entry) return false;
  if (entry.target === undefined && entry.legacyComplete !== undefined) return null;
  if (
    entry.target === undefined &&
    entry.value !== undefined &&
    entry.value > 0 &&
    !knownTracking(h, entry.date)
  )
    return null;
  return isDayComplete(h, entry);
}
export function quotaFor(
  h: Habit,
  entries: Entries,
  date: Date,
  today: Date,
  first = firstCountedDay(h, entries?.values()),
) {
  const q = quotaOf(frequencyOn(date, h));
  if (!q) return null;
  return evaluateQuota(q, date, today, (key) => {
    const d = parseISO(key),
      f = quotaOf(frequencyOn(d, h));
    const eligible =
      h.archived && !h.archivedFrom ? null : key < first || archivedOn(h, key)
        ? false
        : f?.period !== q.period || f.times !== q.times
          ? null
          : isOpenDay(d, h);
    return { eligible, complete: historicalResult(h, entries?.get(key)) };
  });
}


const startOf = (date: Date, period: Quota['period']) =>
  period === 'week' ? startOfWeek(date, { weekStartsOn: 1 }) : startOfMonth(date);

/** Period progress uses the same adjusted quota as regularity. */
export function periodCount(
  habit: Habit,
  byDate: LogsByDate | undefined,
  date: Date,
  asOf: Date = date,
): { done: number; times: number | null; period: Quota['period'] } | null {
  const quota = quotaOf(frequencyOn(date, habit));
  if (!quota) return null;
  const result = quotaFor(habit, byDate, date, asOf)!;
  return { period: quota.period, done: result.eligibleCompleted, times: result.adjustedQuota };
}

export function describePeriod(
  habit: Habit,
  byDate: LogsByDate | undefined,
  date: Date,
  today: Date,
): string | null {
  const count = periodCount(habit, byDate, date, date < today ? date : today);
  if (!count || isPaused(date, habit) || isOver(date, habit)) return null;
  const { done, times, period } = count;
  if (times === null) return 'Quota non reconstructible';
  if (times === 0) return 'Période neutralisée';
  const current = dayKey(startOf(date, period)) === dayKey(startOf(today, period));
  return `${done} / ${times} ${
    period === 'week' ? `cette semaine${current ? '' : '-là'}` : `ce mois-${current ? 'ci' : 'là'}`
  }`;
}

/** Fixed-day expectations only. Flexible quotas are accounted for by period. */
export function expectedDays(habit: Habit, byDate: LogsByDate | undefined): (date: Date) => boolean {
  const first = firstCountedDay(habit, byDate?.values());
  return (date) => dayKey(date) >= first && !(habit.archived && !habit.archivedFrom) &&
    !quotaOf(frequencyOn(date, habit)) && isOpenDay(date, habit);
}

/**
 * Premier jour (yyyy-MM-dd) où l'habitude « compte » pour un taux de
 * complétion : son jour de création (heure locale), ou son plus ancien log si
 * l'historique remonte plus loin (rattrapage rétroactif via la heatmap, import).
 * Compter les jours d'avant comme « attendus » écraserait les taux des
 * habitudes récentes — l'habitude n'existait pas, elle n'a rien « manqué ».
 * Une simple note ne fait pas remonter ce jour : elle ferait surgir des jours manqués.
 * (Les streaks n'en ont pas besoin : leur scan part du premier log.)
 */
export function firstCountedDay(habit: Habit, logs?: Iterable<HabitLog>): string {
  let first = dayKey(parseISO(habit.createdAt));
  for (const log of logs ?? []) if (log.date < first && hasProgress(log)) first = log.date;
  return first;
}

/** Plus ancienne date de log (les `date` sont des clés ISO triables lexicalement). */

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
  const first = firstCountedDay(habit, logs);
  let quotaPeriod: ReturnType<typeof quotaFor> = null;
  let quotaConfig = '';
  let credited = 0;
  const quotaMisses: string[] = [];
  function complete() {
    current++;
    best = Math.max(best,current);
    if(current % FREEZE_EARN_EVERY === 0 && freezes < FREEZE_BANK_CAP) freezes++;
  }
  function miss(key: string) {
    if(freezes > 0) { freezes--; frozenDays.push(key); }
    else current = 0;
  }
  let d = startOfDay(parseISO(first));

  while (d.getTime() <= refTime) {
    const key = dayKey(d);
    const quota = quotaOf(frequencyOn(d,habit));
    if(quota) {
      const config = quota.period + ':' + quota.times;
      if(!quotaPeriod || config !== quotaConfig || key < quotaPeriod.start || key >= quotaPeriod.endExclusive) {
        quotaConfig = config;
        quotaPeriod = quotaFor(habit, logged, d, asOf, first);
        credited = 0; quotaMisses.length = 0;
      }
      if(quotaPeriod?.adjustedQuota != null && key >= first && isOpenDay(d,habit)) {
        if(historicalResult(habit,logged.get(key)) === true) {
          if(credited < quotaPeriod.adjustedQuota) { complete(); credited++; }
        } else quotaMisses.push(key);
      }
      if(quotaPeriod?.closed && dayKey(addDays(d,1)) === quotaPeriod.endExclusive && quotaPeriod.adjustedQuota != null) {
        const deficit = quotaPeriod.adjustedQuota - credited;
        for(const marker of quotaMisses.slice(Math.max(0,quotaMisses.length-deficit))) miss(marker);
      }
    } else if(isExpected(d)) {
      const verdict = historicalResult(habit, logged.get(key));
      if(verdict === true) complete();
      else if(verdict === false && d.getTime() < refTime) miss(key);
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
 * Basé sur la PRÉSENCE d'un log (hors simple note), pas sur `isDayComplete` : le
 * comeback récompense une reprise après une absence réelle, pas le fait de repasser
 * au-dessus d'un objectif un jour où on avait quand même pointé.
 */
export function missedExpectedDaysBeforeLastLog(habit: Habit, logs: HabitLog[]): number {
  const present = logs.filter(hasProgress);
  if (present.length < 2) return 0;
  const sorted = present.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const prev = startOfDay(parseISO(sorted[sorted.length - 2]!.date));
  const last = startOfDay(parseISO(sorted[sorted.length - 1]!.date)).getTime();

  const entries = logsByDate(logs);
  const isExpected = expectedDays(habit, entries);
  let missed = 0;
  for (let d = addDays(prev, 1); d.getTime() < last; d = addDays(d, 1)) {
    if (isExpected(d)) missed++;
    const quota = quotaOf(frequencyOn(d, habit));
    if (quota && dayKey(d) === dayKey(startOf(d, quota.period))) {
      const r = quotaFor(habit, entries, d, new Date(last));
      if (r?.closed && r.endExclusive <= dayKey(new Date(last)) && r.adjustedQuota !== null)
        missed += r.adjustedQuota - (r.credited ?? 0);
    }
  }
  return missed;
}

/** Nombre de jours « complets » (cf. `isDayComplete`) — pas juste le nombre de
 *  lignes de log, pour rester cohérent avec le streak sur les habitudes QUANTITY. */
export function countCompleteDays(habit: Habit, logs: HabitLog[]): number {
  return logs.filter((l) => historicalResult(habit, l) === true).length;
}

/** Compte-t-on des fois plutôt que des jours ? Oui dès que les jours tenus ne sont pas
 *  ceux d'une semaine : « 5 jours d'affilée » tous les 10 jours en couvre cinquante. */
export function countsTimes({ frequency }: Pick<Habit, 'frequency'>): boolean {
  return quotaOf(frequency) !== null || frequency.type === 'EVERY_N_DAYS';
}

/** Unité de la série. */
export function streakUnit(habit: Habit, streak: number): string {
  if (countsTimes(habit)) return 'fois';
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
  const first = firstCountedDay(habit, byDate.values());
  const today = startOfDay(asOf);

  let done = 0;
  let expected = 0;
  const visited = new Set<string>();
  for (let d = today; expected < RECORD_WINDOW && dayKey(d) >= first; d = addDays(d, -1)) {
    const quota = quotaOf(frequencyOn(d, habit));
    if (quota) {
      const r = quotaFor(habit, byDate, d, today, first);
      if (r && visited.has(r.start + quota.period)) continue;
      if (r) visited.add(r.start + quota.period);
      if (r?.closed && r.adjustedQuota !== null) {
        // Do not split an evaluated period across an arbitrary 14-credit boundary.
        if (expected + r.adjustedQuota > RECORD_WINDOW && expected >= 3) break;
        expected += r.adjustedQuota;
        done += r.credited ?? 0;
      }
      continue;
    }
    if (!isExpected(d)) continue;
    const complete = historicalResult(habit, byDate.get(dayKey(d)));
    if (complete === null) continue;
    if (!complete && d.getTime() === today.getTime()) continue;
    expected++;
    if (complete) done++;
  }
  return done > 0 && expected >= 3 ? { done, expected } : null;
}

/** « 13 jours sur les 14 derniers prévus ». */
export function describeRecord(habit: Habit, { done, expected }: RecentRecord): string {
  return countsTimes(habit)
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
    total: countCompleteDays(habit, logs.filter(log => log.date <= dayKey(asOf))),
    freezes: scan.freezes,
    frozenDays: scan.frozenDays,
  };
}
