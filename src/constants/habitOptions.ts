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

/** Suggestions rapides pour l'unité d'une habitude QUANTITY (saisie manuelle) —
 *  l'unité reste un champ libre, ceci ne fait que pré-remplir les cas courants. */
export const UNIT_SUGGESTIONS: readonly string[] = ['L', 'verres', 'km', 'pas', 'pages', 'kcal', 'fois'];

/** Catégories prédéfinies (champ libre, comme `Goal.category`) — proposées en
 *  chips dans les formulaires d'habitude et d'objectif, complétées à l'affichage
 *  par les catégories déjà utilisées par l'utilisateur. Le filtre de l'accueil
 *  se construit sur les catégories réellement utilisées, pas sur cette liste. */
export const CATEGORY_SUGGESTIONS: readonly string[] = [
  'Santé',
  'Sport',
  'Nutrition',
  'Sommeil',
  'Esprit',
  'Apprentissage',
  'Travail',
  'Finances',
  'Social',
  'Famille',
  'Maison',
  'Créativité',
];
