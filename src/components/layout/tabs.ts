import type { IconName } from '../ui/Icon.tsx';

export type TabbedScreen = 'home' | 'stats' | 'goals' | 'badges' | 'activity';

/** Source unique des onglets — partagée par la barre du bas (mobile) et le rail
 *  latéral (grand écran) : un onglet ajouté ici apparaît dans les deux. */
export const TABS: { id: TabbedScreen; icon: IconName; label: string }[] = [
  { id: 'home', icon: 'home', label: 'Aujourd’hui' },
  { id: 'stats', icon: 'barChart', label: 'Stats' },
  { id: 'goals', icon: 'target', label: 'Objectifs' },
  { id: 'badges', icon: 'award', label: 'Réussites' },
  { id: 'activity', icon: 'activity', label: 'Activité' },
];
