import { db } from '../db/db.ts';
import { importBackup, LAST_BACKUP_KEY } from '../hooks/useBackup.ts';
import { PROFILE_KEY } from '../hooks/useProfile.ts';
import { buildDemo } from './demoData.ts';

/** Marque un navigateur rempli par la démonstration : lui seul peut être remis à zéro. */
const DEMO_KEY = 'habit-tracker:demo';

/**
 * `npm run demo` : remplit l'app avant son premier affichage. Ouvrir l'adresse avec
 * `?reset` remet les données de départ, recalées sur aujourd'hui.
 *
 * Ne remplace jamais de vraies données : il faut une app vide, ou déjà en démonstration.
 */
export async function fillDemo(): Promise<void> {
  const isDemo = localStorage.getItem(DEMO_KEY) !== null;
  const isEmpty = localStorage.getItem(PROFILE_KEY) === null && (await db.habits.count()) === 0;
  const reset = new URLSearchParams(location.search).has('reset');
  if (reset) history.replaceState(null, '', location.pathname);
  if (!isEmpty && !(isDemo && reset)) return;

  const now = new Date();
  const demo = buildDemo(now);
  await importBackup(new File([JSON.stringify(demo)], 'demo.json'));
  localStorage.setItem(PROFILE_KEY, JSON.stringify(demo.profile));
  // Sans date, l'accueil ouvrirait sur « pense à sauvegarder ».
  localStorage.setItem(LAST_BACKUP_KEY, now.toISOString());
  localStorage.setItem(DEMO_KEY, now.toISOString());
}
