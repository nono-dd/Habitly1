import type { IconName } from '../ui/Icon.tsx';

export type TabbedScreen = 'home' | 'stats' | 'goals' | 'badges' | 'activity';

/** Source unique des destinations — la navigation latérale les affiche toutes. */
export const TABS: { id: TabbedScreen; icon: IconName; label: string }[] = [
  { id: 'home', icon: 'home', label: 'Aujourd’hui' },
  { id: 'goals', icon: 'target', label: 'Objectifs' },
  { id: 'stats', icon: 'barChart', label: 'Progression' },
  { id: 'badges', icon: 'award', label: 'Réussites' },
  { id: 'activity', icon: 'activity', label: 'Activité' },
];

export const TABS_BARRE_BASSE = TABS.slice(0, 3);
