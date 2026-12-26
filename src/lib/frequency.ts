import { getDay, format, startOfDay, addDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Frequency, Weekday } from '../db/types.ts';

/**
 * Logique métier pure liée à la fréquence des habitudes.
 * Aucune dépendance React ni Dexie → testable unitairement (cf. CLAUDE.md).
 */

/** Clé de jour canonique utilisée pour les HabitLog. */
export function dayKey(date: Date): string {
  // À la main plutôt que par `format` : appelé pour chaque jour de chaque habitude.
  const two = (n: number) => String(n).padStart(2, '0');
  return `${String(date.getFullYear()).padStart(4, '0')}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Millisecondes jusqu'au prochain changement de jour LOCAL (via date-fns,
 *  donc correct les nuits de changement d'heure), plus une petite marge pour
 *  ne jamais se réveiller juste avant minuit si l'horloge dérive. */
export function msUntilNextDay(now: Date): number {
  return startOfDay(addDays(now, 1)).getTime() - now.getTime() + 1_000;
}

/** Peut-on faire une habitude de cette fréquence à la date donnée ? N'importe quel
 *  jour convient à « 3 fois par semaine » ; savoir si ce jour MANQUE à la semaine
 *  demande l'historique (cf. `expectedDays`). */
export function isHabitDueOn(frequency: Frequency, date: Date): boolean {
  if (frequency.type !== 'SPECIFIC_DAYS') return true;
  return frequency.days.includes(getDay(date) as Weekday);
}

/** Premier jour prévu à partir de `from` inclus ; `null` si aucun jour n'est coché. */
export function nextDueDate(frequency: Frequency, from: Date): Date | null {
  for (let i = 0; i < 7; i++) {
    const day = addDays(from, i);
    if (isHabitDueOn(frequency, day)) return day;
  }
  return null;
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
  if (frequency.type === 'TIMES_PER_WEEK') return `${frequency.times} fois par semaine`;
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
