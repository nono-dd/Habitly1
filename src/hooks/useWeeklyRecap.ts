/**
 * Persistance du masquage du récap hebdomadaire (même pattern que useBackup :
 * le composant ne touche jamais localStorage directement). La valeur stockée
 * est la `weekKey` (lundi courant) masquée — le récap de la semaine suivante
 * réapparaît de lui-même.
 */

const DISMISSED_KEY = 'habit-tracker:recapDismissedWeek';

export function getDismissedRecapWeek(): string | null {
  return localStorage.getItem(DISMISSED_KEY);
}

export function dismissRecapForWeek(weekKey: string): void {
  localStorage.setItem(DISMISSED_KEY, weekKey);
}
