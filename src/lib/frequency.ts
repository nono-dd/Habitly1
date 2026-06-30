import { getDay, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Frequency, Weekday } from '../db/types.ts';

/**
 * Logique métier pure liée à la fréquence des habitudes.
 * Aucune dépendance React ni Dexie → testable unitairement (cf. CLAUDE.md).
 */

/** Clé de jour canonique utilisée pour les HabitLog. */
export function dayKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** Une habitude de cette fréquence est-elle prévue à la date donnée ? */
export function isHabitDueOn(frequency: Frequency, date: Date): boolean {
  if (frequency.type === 'DAILY') return true;
  return frequency.days.includes(getDay(date) as Weekday);
}

/** Libellés courts des jours, indexés par `Weekday` (0 = dimanche). */
export const WEEKDAY_LABELS: Record<Weekday, string> = {
  0: 'Dim',
  1: 'Lun',
  2: 'Mar',
  3: 'Mer',
  4: 'Jeu',
  5: 'Ven',
  6: 'Sam',
};

/** Libellés une lettre pour le sélecteur de jours (cf. design : L M M J V S D). */
export const WEEKDAY_INITIALS: Record<Weekday, string> = {
  0: 'D',
  1: 'L',
  2: 'M',
  3: 'M',
  4: 'J',
  5: 'V',
  6: 'S',
};

/** Ordre d'affichage lundi → dimanche. */
export const WEEKDAYS_ORDERED: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

/** Résumé lisible d'une fréquence (séparateur « · » comme dans le design). */
export function describeFrequency(frequency: Frequency): string {
  if (frequency.type === 'DAILY') return 'Tous les jours';
  if (frequency.days.length === 0) return 'Aucun jour';
  if (frequency.days.length === 7) return 'Tous les jours';
  return WEEKDAYS_ORDERED.filter((d) => frequency.days.includes(d))
    .map((d) => WEEKDAY_LABELS[d])
    .join(' · ');
}

/** Date du jour formatée pour un en-tête, ex. « lundi 29 juin ». */
export function formatDayHeader(date: Date): string {
  return format(date, 'EEEE d MMMM', { locale: fr });
}

/** Label mono majuscule de l'en-tête home, ex. « LUN. 29 JUIN ». */
export function formatTodayLabel(date: Date): string {
  return format(date, 'EEE d MMMM', { locale: fr }).toUpperCase();
}

/** Salutation selon l'heure, façon design (« Bonsoir » par défaut). */
export function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 6) return 'Bonne nuit';
  if (h < 18) return 'Bonjour';
  return 'Bonsoir';
}
