import type { IconName } from '../ui/Icon.tsx';

export type TabbedScreen = 'home' | 'stats' | 'goals' | 'badges' | 'activity';

/** Source unique des destinations — la navigation latérale les affiche toutes. */
export const TABS: { id: TabbedScreen; icon: IconName; label: string }[] = [
  { id: 'home', icon: 'home', label: 'Aujourd’hui' },
  { id: 'stats', icon: 'barChart', label: 'Stats' },
  { id: 'goals', icon: 'target', label: 'Objectifs' },
  { id: 'badges', icon: 'award', label: 'Réussites' },
  { id: 'activity', icon: 'activity', label: 'Activité' },
];

/**
 * Onglets de la barre du BAS. Volontairement plus courte que `TABS` : avec le
 * bouton de création au centre, six destinations ne tiennent pas.
 *
 * Mesuré à 320 px avant cette coupe : « Aujourd'hui » occupait 53 px dans un
 * bouton de 53 px — le libellé était à l'exacte limite du débordement.
 *
 * « Activité » est la destination retirée : c'est un fil rétrospectif, de la
 * même famille que Stats, d'où l'entrée qui y mène depuis cet écran. La navigation
 * latérale, elle, n'a pas cette contrainte et garde les cinq.
 */
export const TABS_BARRE_BASSE = TABS.filter((t) => t.id !== 'activity');
