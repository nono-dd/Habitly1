import { getDay, format, startOfDay, addDays, parseISO } from 'date-fns';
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

/** Un nombre de fois à tenir sur une période, les jours étant libres. */
export interface Quota {
  times: number;
  period: 'week' | 'month';
}

/** `null` pour un rythme qui a ses jours. */
export function quotaOf(frequency: Frequency): Quota | null {
  if (frequency.type === 'TIMES_PER_WEEK') return { times: frequency.times, period: 'week' };
  if (frequency.type === 'TIMES_PER_MONTH') return { times: frequency.times, period: 'month' };
  return null;
}

/** Numéro d'un jour civil. En UTC : ni changement d'heure ni analyse de date, on
 *  l'appelle pour chaque jour d'un historique. */
const dayNumber = (year: number, month: number, day: number) => Date.UTC(year, month, day) / 86_400_000;

/** Peut-on faire une habitude de cette fréquence à la date donnée ? N'importe quel
 *  jour convient à « 3 fois par semaine » ; savoir si ce jour MANQUE à la semaine
 *  demande l'historique (cf. `expectedDays`). */
export function isHabitDueOn(frequency: Frequency, date: Date): boolean {
  if (frequency.type === 'SPECIFIC_DAYS') return frequency.days.includes(getDay(date) as Weekday);
  if (frequency.type === 'EVERY_N_DAYS') {
    const { from, every } = frequency;
    const start = dayNumber(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
    const elapsed = dayNumber(date.getFullYear(), date.getMonth(), date.getDate()) - start;
    return elapsed >= 0 && elapsed % every === 0;
  }
  return true;
}

/** Premier jour prévu à partir de `from` inclus ; `null` si aucun jour n'est coché. */
export function nextDueDate(frequency: Frequency, from: Date): Date | null {
  if (frequency.type === 'EVERY_N_DAYS' && dayKey(from) < frequency.from) return parseISO(frequency.from);
  const cycle = frequency.type === 'EVERY_N_DAYS' ? frequency.every : 7;
  for (let i = 0; i < cycle; i++) {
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
  if (frequency.type === 'TIMES_PER_MONTH') return `${frequency.times} fois par mois`;
  if (frequency.type === 'EVERY_N_DAYS') {
    const weeks = frequency.every / 7;
    if (weeks === 1) return 'Toutes les semaines';
    return Number.isInteger(weeks) ? `Toutes les ${weeks} semaines` : `Tous les ${frequency.every} jours`;
  }
  if (frequency.days.length === 0) return 'Aucun jour';
  if (frequency.days.length === 7) return 'Tous les jours';
  return WEEKDAYS_ORDERED.filter((d) => frequency.days.includes(d))
    .map((d) => WEEKDAY_LABELS[d])
    .join(' · ');
}

/** « jusqu'au 30 juin », ou « terminée le 30 juin » une fois passée. */
export function describeEnd(endDate: string, todayKey: string): string {
  const day = format(parseISO(endDate), endDate.slice(0, 4) === todayKey.slice(0, 4) ? 'd MMMM' : 'd MMMM yyyy', {
    locale: fr,
  });
  return endDate < todayKey ? `terminée le ${day}` : `jusqu’au ${day}`;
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

/** « lundi 28 décembre », avec l'année seulement si ce n'est pas la nôtre. */
export function longDay(day: string, today: Date): string {
  const date = parseISO(day);
  return format(date, date.getFullYear() === today.getFullYear() ? 'EEEE d MMMM' : 'EEEE d MMMM yyyy', { locale: fr });
}
