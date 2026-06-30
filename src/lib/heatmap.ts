import { startOfDay, subDays, addDays, getDay } from 'date-fns';
import { dayKey } from './frequency.ts';

/**
 * PHASE 2 — construction de la heatmap « 12 derniers mois » (écran Détail).
 * Pur : prend l'ensemble des jours validés et la date de référence.
 */

export interface HeatCell {
  key: string;
  /** 'filled' | 'empty' | 'future' — la couleur est résolue à l'affichage. */
  state: 'filled' | 'empty' | 'future';
}
export interface HeatWeek {
  key: string;
  days: HeatCell[];
}
export interface HeatMonth {
  key: string;
  /** Décalage horizontal (px) de l'étiquette, aligné sur la colonne de semaine. */
  left: number;
  label: string;
}
export interface Heatmap {
  weeks: HeatWeek[];
  months: HeatMonth[];
}

const MONTHS = ['jan', 'fév', 'mar', 'avr', 'mai', 'juin', 'juil', 'aoû', 'sep', 'oct', 'nov', 'déc'];
const WEEK_COL_PX = 14;

/** 53 semaines (colonnes), 7 jours (lignes lun→dim), se terminant à `ref`. */
export function buildYearHeatmap(logged: ReadonlySet<string>, ref: Date): Heatmap {
  const today = startOfDay(ref);
  let start = subDays(today, 364);
  // Aligner le début sur un lundi : getDay() 0=dim..6=sam → offset vers le lundi.
  start = subDays(start, (getDay(start) + 6) % 7);

  const weeks: HeatWeek[] = [];
  const months: HeatMonth[] = [];
  let lastMonth = -1;
  let cursor = start;

  for (let w = 0; w < 53; w++) {
    const days: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const future = cursor.getTime() > today.getTime();
      const filled = !future && logged.has(dayKey(cursor));
      days.push({ key: `${w}-${d}`, state: future ? 'future' : filled ? 'filled' : 'empty' });
      if (d === 0) {
        const m = cursor.getMonth();
        if (m !== lastMonth) {
          months.push({ key: `m${w}`, left: w * WEEK_COL_PX, label: MONTHS[m]! });
          lastMonth = m;
        }
      }
      cursor = addDays(cursor, 1);
    }
    weeks.push({ key: `w${w}`, days });
  }
  return { weeks, months };
}
