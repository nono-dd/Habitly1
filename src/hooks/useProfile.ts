import { useState } from 'react';
import { isProfileComplete, type Profile } from '../lib/profile.ts';

export const PROFILE_KEY = 'habit-tracker:profile';
/** Ancienne clé (prénom seul) d'avant l'onboarding — sert uniquement à
 *  préremplir le formulaire de bienvenue, puis est supprimée à la sauvegarde. */
const LEGACY_NAME_KEY = 'habit-tracker:userName';

function loadProfile(): Profile | null {
  const raw = localStorage.getItem(PROFILE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Profile;
    return isProfileComplete(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Prénom hérité de l'ancienne préférence, pour préremplir l'onboarding. */
export function legacyUserName(): string {
  return localStorage.getItem(LEGACY_NAME_KEY) ?? '';
}

/**
 * Profil utilisateur (prénom, nom, date de naissance — cf. lib/profile).
 * `null` tant que l'onboarding n'a pas été complété : c'est ce qui déclenche
 * l'écran de bienvenue au premier lancement. localStorage suffit (préférence
 * d'affichage, pas une donnée d'habitude), isolé derrière ce hook comme le
 * reste de la persistance (cf. CLAUDE.md).
 */
export function useProfile(): [Profile | null, (profile: Profile) => void] {
  const [profile, setProfile] = useState<Profile | null>(loadProfile);

  function update(next: Profile) {
    const cleaned: Profile = {
      firstName: next.firstName.trim(),
      lastName: next.lastName.trim(),
      ...(next.birthDate ? { birthDate: next.birthDate } : {}),
    };
    setProfile(cleaned);
    localStorage.setItem(PROFILE_KEY, JSON.stringify(cleaned));
    localStorage.removeItem(LEGACY_NAME_KEY);
  }

  return [profile, update];
}
