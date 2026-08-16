import type { IconName } from '../components/ui/Icon.tsx';

/** Choix proposés dans le formulaire d'habitude (icône + couleur), repris du design. */

/** Icônes proposées à la création. Les six dernières existaient déjà pour
 *  l'interface (nav, réglages) : les exposer ici ne coûte rien et évite que
 *  plusieurs habitudes se ressemblent faute de choix — 8 icônes ne suffisaient
 *  pas à distinguer les 22 modèles (cf. constants/habitTemplates). */
export const HABIT_ICONS: readonly IconName[] = [
  'sun', 'book', 'droplet', 'pen', 'activity', 'moon', 'flame', 'target',
  'dumbbell', 'apple', 'music', 'wallet',
  'home', 'user', 'barChart', 'layers', 'sparkles', 'calendar',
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

/**
 * Couleurs des pastilles de champ (formulaires, réglages) — une teinte par
 * catégorie de champ, façon liste de réglages iOS. Réutilise volontairement
 * les 6 couleurs de `HABIT_COLORS` plutôt que d'ouvrir une palette séparée :
 * même vocabulaire chromatique dans toute l'app, aucune teinte de plus à
 * maintenir. `danger` reste réservé aux actions destructives (cf. tokens.css).
 */
export const FIELD_COLOR = {
  identity: '#7C8BFF', // accent — nom, titre
  appearance: '#A78BFA', // violet — icône, couleur, description
  schedule: '#5BA8E0', // bleu — fréquence, dates, rappel
  tracking: '#5CC8A8', // vert — type de suivi, priorité
  organize: '#E0A458', // ambre — catégorie
  danger: '#E0709A', // rose — archiver / supprimer / abandonner
} as const;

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
  'Bien-être',
  'Apprentissage',
  'Travail',
  'Finances',
  'Social',
  'Famille',
  'Maison',
  'Créativité',
];
