import { isValid, parseISO, startOfDay, differenceInYears } from 'date-fns';
import { dayKey } from './frequency.ts';

/**
 * Validation des saisies utilisateur (pur, testé — cf. CLAUDE.md). Centralise
 * les règles pour que l'onboarding, les réglages et les formulaires appliquent
 * exactement les mêmes bornes, et que rien d'aberrant n'atteigne la base
 * (nom de 10 000 caractères, valeur négative, date de naissance en 1802…).
 */

export const NAME_MAX_LENGTH = 40;
export const HABIT_NAME_MAX_LENGTH = 60;
export const CATEGORY_MAX_LENGTH = 24;
/** Borne basse plausible d'une date de naissance. */
export const MIN_BIRTH_DATE = '1900-01-01';
/** Âge maximum plausible : repère une faute de frappe sur l'année (ex. 1902 au
 *  lieu de 2002) qu'une simple borne 1900→aujourd'hui laisserait passer. */
export const MAX_AGE_YEARS = 120;
/** Plafond d'une saisie quantitative (valeur d'un jour ou objectif). */
export const MAX_QUANTITY_VALUE = 100_000;

/** Nettoie une saisie de texte court : retire les caractères de contrôle et
 *  invisibles, compacte les espaces, tronque à `max`. */
export function sanitizeText(raw: string, max: number): string {
  return raw
    .replace(/\s+/g, ' ') // AVANT \p{C} : \n et \t sont des espaces à préserver en ' '
    .replace(/\p{C}/gu, '') // contrôle, invisibles (zero-width…)
    .trim()
    .slice(0, max)
    .trim();
}

/** Lettres (tous alphabets, accents inclus), puis lettres/espaces/'/-/. —
 *  bloque chiffres, emoji et symboles dans un prénom ou un nom de famille. */
const PERSON_NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;

/** Un prénom/nom est valide une fois nettoyé : non vide et lettres seulement
 *  (apostrophes, tirets, points et espaces autorisés — « Jean-Marc O'Neil »). */
export function isValidPersonName(raw: string): boolean {
  const s = sanitizeText(raw, NAME_MAX_LENGTH);
  return s.length > 0 && PERSON_NAME_RE.test(s);
}

/** Date de naissance : vide = OK (facultative) ; sinon une date réelle entre
 *  MIN_BIRTH_DATE et aujourd'hui (pas de futur, pas d'année fantaisiste), ET un
 *  âge ≤ MAX_AGE_YEARS — la borne 1900 seule laisserait passer un âge de 126 ans,
 *  bien plus probablement une faute de frappe qu'un profil réel. */
export function isValidBirthDate(value: string, ref: Date): boolean {
  if (value === '') return true;
  const parsed = parseISO(value);
  if (!isValid(parsed)) return false;
  if (value < MIN_BIRTH_DATE || dayKey(startOfDay(parsed)) > dayKey(ref)) return false;
  return differenceInYears(startOfDay(ref), startOfDay(parsed)) <= MAX_AGE_YEARS;
}

/** Nombre signé (point de départ d'un objectif, relevé) : zéro et le négatif sont
 *  légitimes (un solde, une dette), on ne borne que la grandeur. `null` si rien n'est
 *  écrit : `Number('')` vaut 0, et un champ vide passerait pour un zéro. */
export function parseSignedNumber(raw: string): number | null {
  const text = raw.replace(/\s/g, '').replace(',', '.');
  const n = Number(text);
  return text !== '' && Number.isFinite(n) && Math.abs(n) <= MAX_QUANTITY_VALUE ? n : null;
}

/** Parse une saisie quantitative (virgule ou point) et la borne : `null` si ce
 *  n'est pas un nombre fini strictement positif ≤ MAX_QUANTITY_VALUE.
 *  `allowZero` : pour CORRIGER un total, 0 est légitime (« je n'ai rien fait »). */
export function parseQuantity(raw: string, { allowZero = false } = {}): number | null {
  const text = raw.replace(/\s/g, '').replace(',', '.'); // « 10 000 » s'écrit avec son espace
  if (text === '') return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || (n === 0 && !allowZero) || n > MAX_QUANTITY_VALUE) return null;
  return n;
}
