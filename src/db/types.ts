/**
 * Modèle de données (cf. CLAUDE.md).
 * Les types sont définis ici, indépendamment de Dexie, pour rester réutilisables
 * par la logique métier pure (lib/) sans dépendance à la couche persistance.
 */

/** 0 = dimanche … 6 = samedi — aligné sur `getDay()` de date-fns. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Fréquence d'une habitude. Deux modes seulement pour le MVP (cf. CLAUDE.md) :
 * - DAILY : tous les jours
 * - SPECIFIC_DAYS : certains jours de la semaine
 * Le mode "X fois/semaine" est hors scope (l'unité du streak changerait).
 */
export type Frequency =
  | { type: 'DAILY' }
  | { type: 'SPECIFIC_DAYS'; days: Weekday[] };

export interface Habit {
  id: string;
  name: string;
  /** Emoji représentant l'habitude. */
  icon: string;
  /** Couleur d'accent (hex), choisie par l'utilisateur. */
  color: string;
  frequency: Frequency;
  /** ISO 8601 (`new Date().toISOString()`). */
  createdAt: string;
  archived: boolean;
}

export interface HabitLog {
  id: string;
  habitId: string;
  /** Jour du check-in au format `yyyy-MM-dd`. Unité métier (streaks, heatmap). */
  date: string;
  /** Instant exact du check-in (ISO 8601). Sert à l'horodatage du fil d'activité ;
   *  l'unicité et les streaks restent basés sur `date`. */
  createdAt: string;
  note?: string;
}

/** Append-only : jamais retiré une fois acquis (cf. CLAUDE.md). Phase 2. */
export interface EarnedBadge {
  id: string;
  habitId?: string;
  badgeType: string;
  /** ISO 8601. */
  earnedAt: string;
}
