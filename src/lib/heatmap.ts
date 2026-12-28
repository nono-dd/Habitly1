import {
  startOfDay,
  subDays,
  addDays,
  getDay,
  startOfMonth,
  startOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  format,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../db/types.ts';
import { trackingOn } from './versions.ts';
import { dayKey } from './frequency.ts';
import { dayStates, type DayState } from './dayState.ts';
import { historicalResult, scanStreaks } from './streaks.ts';
import { targetOf, logsByDate } from './tracking.ts';

/**
 * PHASE 3 — grille annuelle par habitude (façon HabitKit) + grille calendrier
 * mensuelle (écran Stats). Pur : prend l'habitude/ses logs et la date de référence.
 */

export interface HeatCell {
  key: string;
  /** Jour de la cellule (yyyy-MM-dd) — permet le check-in rétroactif au tap. */
  date: string;
  /** Ce que ce jour a été — l'apparence est résolue à l'affichage (cf. `cellStyle`). */
  state: DayState;
  /** Intensité d'affichage seulement (0 = vide/futur, jamais utilisé pour le
   *  streak). BOOLEAN : 1 si complet. QUANTITY : paliers sur value/target. */
  level: 0 | 1 | 2 | 3 | 4;
}
export interface HeatWeek {
  key: string;
  days: HeatCell[];
}
export interface HeatMonth {
  key: string;
  /** Rang de la colonne de semaine que l'étiquette surmonte. */
  week: number;
  label: string;
}
export interface Heatmap {
  weeks: HeatWeek[];
  months: HeatMonth[];
}

const MONTHS = ['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'aoû', 'sep', 'oct', 'nov', 'déc'];

/**
 * Niveau d'intensité d'affichage (0-4) pour le jour `log` d'une habitude.
 * BOOLEAN : 1 si le jour est complet, 0 sinon. QUANTITY / CHECKLIST : paliers
 * sur le ratio avancement/cible (100–124% / 125–149% / 150–199% / ≥200% →
 * niveaux 1 à 4), 0 si le jour n'est pas complet (pas de log, ou valeur sous
 * l'objectif) — ne duplique pas la règle « jour complet », déléguée à
 * `isDayComplete`.
 *
 * La cible est celle qui faisait foi CE JOUR-LÀ (`targetOf`), comme pour la
 * complétion : sans quoi une case pourrait pâlir alors que le jour reste
 * validé, l'intensité et le verdict ne parlant plus de la même cible. Une
 * CHECKLIST plafonne naturellement au niveau 1 — on ne coche pas plus d'étapes
 * qu'il n'y en a.
 */
export function cellIntensity(habit: Habit, log: HabitLog | undefined): 0 | 1 | 2 | 3 | 4 {
  if (historicalResult(habit, log) !== true || !log) return 0;
  const tracking = trackingOn(habit, log.date);
  const target = targetOf(tracking, log);
  if (target <= 0) return 1;
  const ratio = (log!.value ?? 0) / target;
  if (ratio >= 2) return 4;
  if (ratio >= 1.5) return 3;
  if (ratio >= 1.25) return 2;
  return 1;
}

/** `weeks` semaines (colonnes), 7 jours (lignes lun→dim), se terminant à `ref`.
 *  `frozenDays` évite un second scan à qui a déjà lancé `scanStreaks`. */
export function buildYearHeatmap(
  habit: Habit,
  logs: HabitLog[],
  ref: Date,
  weeks = 53,
  frozenDays: readonly string[] = scanStreaks(habit, logs, ref).frozenDays,
): Heatmap {
  const byDate = logsByDate(logs);
  const stateOf = dayStates(habit, byDate, ref, frozenDays);
  const today = startOfDay(ref);
  let start = subDays(today, (weeks - 1) * 7);
  // Aligner le début sur un lundi : getDay() 0=dim..6=sam → offset vers le lundi.
  start = subDays(start, (getDay(start) + 6) % 7);

  const weekList: HeatWeek[] = [];
  const months: HeatMonth[] = [];
  let lastMonth = -1;
  let cursor = start;

  for (let w = 0; w < weeks; w++) {
    const days: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const key = dayKey(cursor);
      const state = stateOf(cursor);
      days.push({
        key: `${w}-${d}`,
        date: key,
        state,
        level: state === 'done' ? cellIntensity(habit, byDate.get(key)) : 0,
      });
      if (d === 0) {
        const m = cursor.getMonth();
        if (m !== lastMonth) {
          months.push({ key: `m${w}`, week: w, label: MONTHS[m]! });
          lastMonth = m;
        }
      }
      cursor = addDays(cursor, 1);
    }
    weekList.push({ key: `w${w}`, days });
  }
  return { weeks: weekList, months };
}

export interface MonthDayCell {
  key: string;
  date: Date;
  /** false = jour de padding (mois précédent/suivant), gardé pour aligner les semaines à 7 cellules. */
  inMonth: boolean;
  isToday: boolean;
  /** Ratio de complétion global du jour (0-100), ou `null` si aucune habitude
   *  n'était due ce jour-là, hors-mois, ou dans le futur (cellule neutre). */
  ratio: number | null;
}
export interface MonthWeek {
  key: string;
  days: MonthDayCell[]; // toujours 7
}
export interface MonthCalendar {
  weeks: MonthWeek[]; // toujours 6 (hauteur fixe, évite un saut visuel en navigant)
  monthLabel: string;
}

function titlecase(s: string): string {
  return s.length === 0 ? s : s[0]!.toUpperCase() + s.slice(1);
}

/**
 * Grille calendrier (lun→dim) du mois contenant `monthRef`, toujours paddée à
 * 6 lignes (hauteur stable en naviguant mois par mois). `ratioForDay` n'est
 * appelé que pour les jours du mois qui ne sont pas dans le futur — jamais
 * pour le padding hors-mois ni les jours futurs, systématiquement `ratio: null`.
 */
export function buildMonthCalendar(
  monthRef: Date,
  ratioForDay: (date: Date) => number | null,
  today: Date = new Date(),
): MonthCalendar {
  const todayStart = startOfDay(today);
  const gridStart = startOfWeek(startOfMonth(monthRef), { weekStartsOn: 1 });
  const gridEnd = addDays(gridStart, 6 * 7 - 1); // 6 semaines fixes

  const allDays = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const weekList: MonthWeek[] = [];
  for (let w = 0; w < 6; w++) {
    const days: MonthDayCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = allDays[w * 7 + d]!;
      const inMonth = isSameMonth(date, monthRef);
      const isFuture = startOfDay(date).getTime() > todayStart.getTime();
      days.push({
        key: dayKey(date),
        date,
        inMonth,
        // Gardé par `inMonth` : sinon un jour de padding (mois adjacent affiché
        // pour compléter la grille) pourrait porter l'anneau « aujourd'hui »
        // en naviguant sur un autre mois que le mois courant.
        isToday: inMonth && isSameDay(date, today),
        ratio: inMonth && !isFuture ? ratioForDay(date) : null,
      });
    }
    weekList.push({ key: `mw${w}`, days });
  }

  return { weeks: weekList, monthLabel: titlecase(format(monthRef, 'MMMM yyyy', { locale: fr })) };
}
