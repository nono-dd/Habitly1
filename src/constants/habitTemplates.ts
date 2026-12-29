import type { Frequency, TrackingType } from '../db/types.ts';
import type { IconName } from '../components/ui/Icon.tsx';

/**
 * Modèles d'habitude proposés à la création, sous le champ de saisie (cf.
 * `TemplateSuggestions`). Données pures, aucune persistance : un modèle n'est qu'un jeu de
 * valeurs de départ pour `HabitForm`, que l'utilisateur reste libre de modifier
 * avant d'enregistrer. Rien n'est figé — un modèle appliqué produit une habitude
 * ordinaire, indiscernable d'une habitude créée à la main.
 *
 * Deux règles tenues volontairement :
 *
 * 1. **Pas de `reminderTime`.** Le renseigner déclencherait la demande de
 *    permission de notification (cf. `HabitForm`) sur un simple tap de modèle,
 *    avant même que l'habitude existe. Le rappel se règle après, en connaissance
 *    de cause.
 * 2. **Icônes, couleurs et catégories puisées dans les listes existantes**
 *    (`HABIT_ICONS`, `HABIT_COLORS`, `CATEGORY_SUGGESTIONS`) — un modèle ne doit
 *    jamais introduire une valeur que le formulaire ne saurait pas réafficher.
 *    C'est vérifié par `habitTemplates.test.ts`.
 *
 * Les couleurs suivent la catégorie plutôt que l'habitude : deux habitudes de
 * la même famille se repèrent alors d'un coup d'œil sur l'accueil, où la
 * pastille de catégorie reprend justement `habit.color`.
 */
export interface HabitTemplate {
  /** Identifiant stable — clé de liste, et repère de test qui survit à un
   *  changement de libellé. Jamais persisté : l'habitude créée n'en garde rien. */
  id: string;
  name: string;
  icon: IconName;
  color: string;
  frequency: Frequency;
  tracking: TrackingType;
  category: string;
}

/* Jours : 0 = dimanche … 6 = samedi (cf. `Weekday`, aligné sur `getDay()`). */
const LUN_MER_VEN: Frequency = { type: 'SPECIFIC_DAYS', days: [1, 3, 5] };
const MAR_JEU_SAM: Frequency = { type: 'SPECIFIC_DAYS', days: [2, 4, 6] };
const SEMAINE: Frequency = { type: 'SPECIFIC_DAYS', days: [1, 2, 3, 4, 5] };
const DIMANCHE: Frequency = { type: 'SPECIFIC_DAYS', days: [0] };
const QUOTIDIEN: Frequency = { type: 'DAILY' };

const OUI_NON: TrackingType = { type: 'BOOLEAN' };
/** Objectif chiffré saisi à la main (ex. 2 L, 20 pages). */
const quantite = (unit: string, target: number): TrackingType => ({
  type: 'QUANTITY',
  unit,
  target,
  inputMode: 'manual',
});
/** Objectif de durée, mesuré au chronomètre intégré (unité en minutes). */
const chrono = (minutes: number): TrackingType => ({
  type: 'QUANTITY',
  unit: 'min',
  target: minutes,
  inputMode: 'timer',
});
/**
 * Petite routine cochable : le jour se valide quand TOUTES les étapes le sont.
 *
 * Les ids sont numérotés plutôt que tirés au hasard, et c'est volontaire : ils
 * n'ont besoin d'être uniques QUE dans leur propre checklist (c'est ainsi que
 * les check-ins les référencent, cf. `HabitLog.checkedItems`), et deux modèles
 * peuvent donc réutiliser `e1` sans risque. Une étape ajoutée plus tard depuis
 * le formulaire reçoit un UUID : les deux formes cohabitent sans collision.
 */
const etapes = (...labels: string[]): TrackingType => ({
  type: 'CHECKLIST',
  items: labels.map((label, i) => ({ id: `e${i + 1}`, label })),
});

/** Une teinte par famille (cf. `HABIT_PALETTE`). */
export const FAMILY_COLORS = {
  Santé: '#5DB9F5',
  Sport: '#FF7F73',
  Nutrition: '#9BD14F',
  Sommeil: '#B79BFF',
  Esprit: '#8396FF',
  'Bien-être': '#F58BC0',
  Apprentissage: '#45CFA8',
  Travail: '#A3AEC2',
  Créativité: '#FF9A52',
  Maison: '#F6C445',
  Finances: '#3FC4DB',
  Social: '#E58CF2',
} as const;

export const HABIT_TEMPLATES: readonly HabitTemplate[] = [
  // ── Santé ──
  { id: 'eau', name: 'Boire de l’eau', icon: 'droplet', color: FAMILY_COLORS.Santé, frequency: QUOTIDIEN, tracking: quantite('L', 2), category: 'Santé' },
  { id: 'pas', name: '10 000 pas', icon: 'activity', color: FAMILY_COLORS.Santé, frequency: QUOTIDIEN, tracking: quantite('pas', 10000), category: 'Santé' },
  { id: 'vitamines', name: 'Vitamines', icon: 'target', color: FAMILY_COLORS.Santé, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Santé' },

  // ── Sport ──
  /* En étapes plutôt qu'en oui/non : une séance est une séquence, et l'échauffement
     comme les étirements sont précisément ce qu'on saute quand rien ne le rappelle. */
  { id: 'sport', name: 'Séance de sport', icon: 'dumbbell', color: FAMILY_COLORS.Sport, frequency: LUN_MER_VEN, tracking: etapes('Échauffement', 'Renforcement', 'Étirements'), category: 'Sport' },
  { id: 'course', name: 'Course à pied', icon: 'activity', color: FAMILY_COLORS.Sport, frequency: MAR_JEU_SAM, tracking: quantite('km', 5), category: 'Sport' },
  { id: 'corde', name: 'Corde à sauter', icon: 'dumbbell', color: FAMILY_COLORS.Sport, frequency: LUN_MER_VEN, tracking: { type: 'QUANTITY', unit: 'min', target: 25, inputMode: 'timer', intervals: { work: 300, rest: 60 } }, category: 'Sport' },
  { id: 'etirements', name: 'Étirements', icon: 'dumbbell', color: FAMILY_COLORS.Sport, frequency: QUOTIDIEN, tracking: chrono(10), category: 'Sport' },

  // ── Nutrition ──
  { id: 'fruits-legumes', name: '5 fruits & légumes', icon: 'apple', color: FAMILY_COLORS.Nutrition, frequency: QUOTIDIEN, tracking: quantite('portions', 5), category: 'Nutrition' },
  { id: 'sans-sucre', name: 'Pas de sucre ajouté', icon: 'apple', color: FAMILY_COLORS.Nutrition, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Nutrition' },

  // ── Sommeil ──
  { id: 'coucher-tot', name: 'Se coucher avant 23 h', icon: 'moon', color: FAMILY_COLORS.Sommeil, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Sommeil' },
  { id: 'sans-ecran', name: 'Pas d’écran le soir', icon: 'moon', color: FAMILY_COLORS.Sommeil, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Sommeil' },
  /* Les deux modèles ci-dessus sont des RÈGLES (une limite qu'on tient ou non) ;
     celui-ci est une SÉQUENCE. D'où les étapes, et l'absence de doublon malgré
     la catégorie commune. */
  { id: 'routine-soir', name: 'Routine du soir', icon: 'moon', color: FAMILY_COLORS.Sommeil, frequency: QUOTIDIEN, tracking: etapes('Préparer le lendemain', 'Ranger la cuisine', 'Lecture au calme'), category: 'Sommeil' },

  // ── Esprit ──
  { id: 'meditation', name: 'Méditation', icon: 'sun', color: FAMILY_COLORS.Esprit, frequency: QUOTIDIEN, tracking: chrono(10), category: 'Esprit' },
  { id: 'gratitude', name: 'Journal de gratitude', icon: 'pen', color: FAMILY_COLORS.Esprit, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Esprit' },
  { id: 'respiration', name: 'Cohérence cardiaque', icon: 'sun', color: FAMILY_COLORS.Esprit, frequency: QUOTIDIEN, tracking: chrono(5), category: 'Esprit' },

  /* ── Bien-être ──
     Volontairement distincte de « Santé » (le corps, mesurable) et d'« Esprit »
     (la pratique mentale) : ce qu'on s'accorde à soi. Rien ici ne double un
     modèle existant — « Pas d'écran le soir » couvre déjà le coucher, d'où la
     pause de MIDI plutôt qu'une seconde règle d'écran. */
  { id: 'air-libre', name: 'Prendre l’air', icon: 'sun', color: FAMILY_COLORS['Bien-être'], frequency: QUOTIDIEN, tracking: chrono(20), category: 'Bien-être' },
  { id: 'douche-froide', name: 'Douche froide', icon: 'droplet', color: FAMILY_COLORS['Bien-être'], frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Bien-être' },
  { id: 'pause-dejeuner', name: 'Vraie pause déjeuner', icon: 'apple', color: FAMILY_COLORS['Bien-être'], frequency: SEMAINE, tracking: OUI_NON, category: 'Bien-être' },
  { id: 'temps-pour-soi', name: 'Temps pour soi', icon: 'sparkles', color: FAMILY_COLORS['Bien-être'], frequency: QUOTIDIEN, tracking: chrono(30), category: 'Bien-être' },
  /* Le seul recoupement assumé du catalogue : « Grand verre d'eau » côtoie le
     modèle « Boire de l'eau ». Ce n'est pas le même geste — l'un est une étape
     du lever, l'autre un objectif à tenir sur la journée entière — et les deux
     approches s'excluent en pratique, l'utilisateur choisissant l'une ou l'autre. */
  { id: 'routine-matin', name: 'Routine du matin', icon: 'sun', color: FAMILY_COLORS['Bien-être'], frequency: QUOTIDIEN, tracking: etapes('Grand verre d’eau', 'S’étirer', 'Trois objectifs du jour'), category: 'Bien-être' },

  // ── Apprentissage ──
  { id: 'lecture', name: 'Lecture', icon: 'book', color: FAMILY_COLORS.Apprentissage, frequency: QUOTIDIEN, tracking: quantite('pages', 20), category: 'Apprentissage' },
  { id: 'langue', name: 'Langue étrangère', icon: 'book', color: FAMILY_COLORS.Apprentissage, frequency: QUOTIDIEN, tracking: chrono(15), category: 'Apprentissage' },

  // ── Travail ──
  { id: 'concentration', name: 'Session de concentration', icon: 'target', color: FAMILY_COLORS.Travail, frequency: SEMAINE, tracking: chrono(50), category: 'Travail' },
  { id: 'inbox-zero', name: 'Boîte mail à zéro', icon: 'layers', color: FAMILY_COLORS.Travail, frequency: SEMAINE, tracking: OUI_NON, category: 'Travail' },

  // ── Créativité ──
  { id: 'ecriture', name: 'Écriture', icon: 'pen', color: FAMILY_COLORS.Créativité, frequency: QUOTIDIEN, tracking: quantite('mots', 500), category: 'Créativité' },
  { id: 'musique', name: 'Instrument de musique', icon: 'music', color: FAMILY_COLORS.Créativité, frequency: LUN_MER_VEN, tracking: chrono(20), category: 'Créativité' },

  // ── Maison ──
  { id: 'lit', name: 'Faire son lit', icon: 'home', color: FAMILY_COLORS.Maison, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Maison' },
  { id: 'rangement', name: 'Ranger 10 minutes', icon: 'home', color: FAMILY_COLORS.Maison, frequency: QUOTIDIEN, tracking: chrono(10), category: 'Maison' },

  // ── Finances & Social ──
  { id: 'depenses', name: 'Noter ses dépenses', icon: 'wallet', color: FAMILY_COLORS.Finances, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Finances' },
  { id: 'proches', name: 'Appeler un proche', icon: 'user', color: FAMILY_COLORS.Social, frequency: DIMANCHE, tracking: OUI_NON, category: 'Social' },
];
