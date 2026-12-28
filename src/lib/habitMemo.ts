import type { Habit, HabitLog } from '../db/types.ts';

/**
 * Signature d'un couple (habitude, ses logs) pour un jour donné : deux appels
 * qui produisent la même signature produisent forcément les mêmes séries et la
 * même grille, on peut donc réutiliser le résultat précédent.
 *
 * Pourquoi : cocher UNE habitude fait recalculer TOUTES les autres, alors que
 * rien n'a changé pour elles. Mesuré sur 1 200 logs (~3 ans) :
 *   scanStreaks       7,58 ms      buildYearHeatmap  1,22 ms
 *   cette signature   0,26 ms
 * Soit ~8,8 ms évités par habitude inchangée, pour 0,26 ms de vérification.
 *
 * Ce n'est PAS une valeur dérivée stockée (cf. CLAUDE.md) : rien ne va en base,
 * le cache ne survit pas au rechargement, et une signature qui change refait
 * toujours le calcul complet.
 *
 * Piège central : un jour ANCIEN peut être édité (rattrapage via la heatmap du
 * détail, correction d'une quantité). Ni le nombre de logs ni le plus récent ne
 * bougent alors — la signature doit donc parcourir TOUT le contenu, sans quoi on
 * afficherait une série périmée.
 */
export function habitSignature(habit: Habit, logs: HabitLog[], todayKey: string): string {
  // Repli sur chaque (jour, valeur, cible figée) : exactement ce que lit
  // `isDayComplete`. Les nombres passent par leur TEXTE : repliés tels quels,
  // `| 0` en tronquait les décimales, et 1 L se confondait avec 1,5 L.
  let empreinte = 0;
  for (const log of logs) {
    const t = `${log.date}:${log.value ?? ''}:${log.target ?? ''}:${log.legacyComplete ?? ''};`;
    for (let i = 0; i < t.length; i++) empreinte = (empreinte * 31 + t.charCodeAt(i)) | 0;
  }

  // Champs de l'habitude dont dépendent séries et grille : la fréquence, les
  // pauses et la fin décident des jours attendus, le suivi de ce qu'est un jour « complet », `createdAt`
  // et la couleur du rendu de la grille.
  return [
    todayKey,
    logs.length,
    empreinte,
    habit.createdAt,
    habit.color,
    JSON.stringify(habit.frequency),
    JSON.stringify(habit.frequencyHistory ?? null),
    JSON.stringify(habit.pauses ?? null),
    habit.endDate ?? '',
    JSON.stringify(habit.tracking ?? null),
    JSON.stringify(habit.trackingVersions ?? null),
    habit.archived,
    habit.archivedFrom ?? '',
    JSON.stringify(habit.archivePeriods ?? null),
  ].join('|');
}
