import type { Habit } from '../db/types.ts';

/**
 * Ordre d'affichage manuel des habitudes (accueil). Pur, testé — la persistance
 * (`moveHabit`) vit dans src/hooks/useHabits.ts.
 *
 * `order` est optionnel : les habitudes sans rang (créées avant la
 * fonctionnalité, backups anciens) passent après celles qui en ont un, triées
 * par date de création. Le premier déplacement normalise tous les rangs.
 */

/** Tri stable : `order` croissant d'abord, les sans-rang ensuite par `createdAt`. */
export function sortHabits(habits: Habit[]): Habit[] {
  return [...habits].sort((a, b) => {
    const ao = a.order ?? Number.POSITIVE_INFINITY;
    const bo = b.order ?? Number.POSITIVE_INFINITY;
    if (ao !== bo) return ao - bo;
    return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
  });
}

/**
 * Ordre complet d'ids après réordonnancement d'un SOUS-ENSEMBLE affiché (la
 * liste de l'accueil est filtrée : habitudes du jour, catégorie). Les éléments
 * du sous-ensemble occupent les mêmes positions qu'avant dans la liste
 * complète, mais dans leur nouvel ordre relatif ; les autres ne bougent pas.
 * Un id du sous-ensemble absent de `fullIds` est ignoré (défensif).
 */
export function applySubsetOrder(fullIds: string[], subsetNewOrder: string[]): string[] {
  const subset = new Set(subsetNewOrder.filter((id) => fullIds.includes(id)));
  const queue = subsetNewOrder.filter((id) => subset.has(id));
  let i = 0;
  return fullIds.map((id) => (subset.has(id) ? queue[i++]! : id));
}
