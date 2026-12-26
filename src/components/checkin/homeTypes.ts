import type { HabitLog } from '../../db/types.ts';
import type { DayState } from '../../lib/dayState.ts';
import type { RecentRecord } from '../../lib/streaks.ts';
import type { Heatmap } from '../../lib/heatmap.ts';
import type { RowPause } from '../habits/HabitRow.tsx';

/** Une colonne de jour : une case par habitude attendue ce jour-là. */
export interface WeekStripDay {
  date: Date;
  key: string;
  cells: { id: string; color: string; done: boolean }[];
  /** Habitudes à montrer ce jour-là. Plus large que `cells` : « 3 fois par
   *  semaine » se coche n'importe quand, sans rien devoir à cette journée. */
  listed: string[];
}

export interface WeekDayCell {
  date: Date;
  key: string;
  /** Initiale du jour (L M M J V S D). */
  label: string;
  state: DayState;
  /** Avancement du jour (0-100) : une quantité entamée se voit. */
  pct: number;
  isToday: boolean;
}

export interface HabitMeta {
  done: boolean;
  /** En pause le jour affiché, et pas faite pour autant. */
  pause: RowPause | undefined;
  streak: number;
  /** Relevé des derniers jours attendus, quand aucune série n'est en cours. */
  record: RecentRecord | null;
  /** « 2 / 3 cette semaine », pour une habitude sans jour prévu. */
  weekLabel: string | null;
  /** Encore utile à la semaine, sans être dû ce jour-là. */
  optional: boolean;
  /** Mini-grille façon HabitKit (DetailedCard), colorée par `habit.color`. */
  miniHeatmap: Heatmap;
  /** Derniers jours (du plus ancien à aujourd'hui), cliquables pour corriger un
   *  oubli sans quitter l'accueil. Sept au téléphone, trois semaines au-delà. */
  week: WeekDayCell[];
  /** Hier semble oublié (cf. lib/yesterday). */
  forgotten: boolean;
  /** Check-in du jour AFFICHÉ (aujourd'hui, ou le jour choisi dans la semaine). */
  dayLog: HabitLog | undefined;
}
