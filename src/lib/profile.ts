import { differenceInYears, isValid, parseISO, startOfDay } from 'date-fns';

/**
 * Profil utilisateur (mono-utilisateur, cf. CLAUDE.md). Le prénom est demandé
 * à la première ouverture ; le nom et la date de naissance, facultatifs, se
 * complètent dans les réglages.
 * On stocke la DATE DE NAISSANCE, jamais l'âge : une valeur dérivée stockée
 * serait fausse à chaque anniversaire — même règle que pour les streaks.
 */
export interface Profile {
  firstName: string;
  /** Vide tant qu'il n'a pas été renseigné. */
  lastName: string;
  /** yyyy-MM-dd — facultative (l'onboarding permet de la laisser vide). */
  birthDate?: string;
}

/** Âge en années révolues à la date `ref`, ou `null` si la date est absente,
 *  invalide ou dans le futur (saisie erronée : mieux vaut rien qu'un âge négatif). */
export function computeAge(birthDate: string | undefined, ref: Date): number | null {
  if (!birthDate) return null;
  const parsed = parseISO(birthDate);
  if (!isValid(parsed)) return null;
  const age = differenceInYears(startOfDay(ref), startOfDay(parsed));
  return age < 0 ? null : age;
}

/** Un profil enregistré clôt le premier lancement, même sans prénom : « Passer » est permis. */
export function isProfileComplete(profile: Profile | null): profile is Profile {
  return typeof profile?.firstName === 'string';
}
