import type { IconName } from '../components/ui/Icon.tsx';

/** Choix proposés dans le formulaire d'habitude (icône + couleur), repris du design. */

export const HABIT_ICONS: readonly IconName[] = [
  'sun', 'book', 'droplet', 'pen', 'activity', 'moon', 'flame', 'target',
];

/** Palette d'accents du design. Valeur hex stockée telle quelle sur l'habitude. */
export const HABIT_COLORS: readonly string[] = [
  '#7C8BFF', // accent
  '#5CC8A8', // vert
  '#5BA8E0', // bleu
  '#E0A458', // ambre
  '#E0709A', // rose
  '#A78BFA', // violet
];

export const DEFAULT_ICON: IconName = 'sun';
export const DEFAULT_COLOR = '#7C8BFF';
