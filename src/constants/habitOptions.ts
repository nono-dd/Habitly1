import type { IconName } from '../components/ui/Icon.tsx';

/** Choix proposés dans le formulaire d'habitude (icône + couleur), repris du design. */

/** Icônes proposées à la création. Les six dernières existaient déjà pour
 *  l'interface (nav, réglages) : les exposer ici ne coûte rien et évite que
 *  plusieurs habitudes se ressemblent faute de choix — 8 icônes ne suffisaient
 *  pas à distinguer les 22 modèles (cf. constants/habitTemplates). */
export const HABIT_ICONS: readonly IconName[] = [
  'lotus', 'mountain', 'chat', 'glass', 'stretch', 'plant',
  'sun', 'book', 'droplet', 'pen', 'activity', 'moon', 'flame', 'target',
  'dumbbell', 'apple', 'music', 'wallet',
  'home', 'user', 'barChart', 'layers', 'sparkles', 'calendar',
];

/** Nom lu par un lecteur d'écran pour chaque icône proposée. */
export const ICON_NAMES: Partial<Record<IconName, string>> = {
  lotus: 'méditation', mountain: 'montagne', chat: 'bulle', glass: 'verre', stretch: 'étirement', plant: 'plante',
  sun: 'soleil', book: 'livre', droplet: 'goutte', pen: 'crayon', activity: 'pouls', moon: 'lune',
  flame: 'flamme', target: 'cible', dumbbell: 'haltère', apple: 'pomme', music: 'musique',
  wallet: 'portefeuille', home: 'maison', user: 'personne', barChart: 'graphique',
  layers: 'calques', sparkles: 'étincelles', calendar: 'calendrier',
};

/**
 * Palette des habitudes. Règle : chaque teinte porte un texte à l'encre
 * (`--color-on-color`) à 4,5:1 au moins — une habitude faite se peint en aplat,
 * et son nom doit rester lisible dessus (vérifié par habitOptions.test.ts).
 * La valeur hex est stockée telle quelle sur l'habitude : retirer une teinte
 * d'ici ne change rien aux habitudes existantes.
 */
export const HABIT_PALETTE = [
  { hex: '#F6C445', name: 'Jonquille' },
  { hex: '#FF9A52', name: 'Mandarine' },
  { hex: '#FF7F73', name: 'Corail' },
  { hex: '#F58BC0', name: 'Dragée' },
  { hex: '#B79BFF', name: 'Lilas' },
  { hex: '#8396FF', name: 'Pervenche' },
  { hex: '#5DB9F5', name: 'Ciel' },
  { hex: '#45CFA8', name: 'Menthe' },
  { hex: '#9BD14F', name: 'Pomme' },
  { hex: '#A3AEC2', name: 'Ardoise' },
  { hex: '#3FC4DB', name: 'Lagon' },
  { hex: '#E58CF2', name: 'Orchidée' },
  { hex: '#D9B08C', name: 'Sable' },
] as const;

export const HABIT_COLORS: readonly string[] = HABIT_PALETTE.map((c) => c.hex);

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
