import type { Frequency, TrackingType } from '../db/types.ts';
import type { IconName } from '../components/ui/Icon.tsx';

/**
 * Modèles d'habitude proposés à la création (galerie affichée avant le
 * formulaire). Données pures, aucune persistance : un modèle n'est qu'un jeu de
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

const VERT = '#5CC8A8';
const ROSE = '#E0709A';
const VIOLET = '#A78BFA';
const ACCENT = '#7C8BFF';
const BLEU = '#5BA8E0';
const AMBRE = '#E0A458';

export const HABIT_TEMPLATES: readonly HabitTemplate[] = [
  // ── Santé ──
  { id: 'eau', name: 'Boire de l’eau', icon: 'droplet', color: VERT, frequency: QUOTIDIEN, tracking: quantite('L', 2), category: 'Santé' },
  { id: 'pas', name: '10 000 pas', icon: 'activity', color: VERT, frequency: QUOTIDIEN, tracking: quantite('pas', 10000), category: 'Santé' },
  { id: 'vitamines', name: 'Vitamines', icon: 'target', color: VERT, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Santé' },

  // ── Sport ──
  /* En étapes plutôt qu'en oui/non : une séance est une séquence, et l'échauffement
     comme les étirements sont précisément ce qu'on saute quand rien ne le rappelle. */
  { id: 'sport', name: 'Séance de sport', icon: 'dumbbell', color: ROSE, frequency: LUN_MER_VEN, tracking: etapes('Échauffement', 'Renforcement', 'Étirements'), category: 'Sport' },
  { id: 'course', name: 'Course à pied', icon: 'activity', color: ROSE, frequency: MAR_JEU_SAM, tracking: quantite('km', 5), category: 'Sport' },
  { id: 'etirements', name: 'Étirements', icon: 'dumbbell', color: ROSE, frequency: QUOTIDIEN, tracking: chrono(10), category: 'Sport' },

  // ── Nutrition ──
  { id: 'fruits-legumes', name: '5 fruits & légumes', icon: 'apple', color: VERT, frequency: QUOTIDIEN, tracking: quantite('portions', 5), category: 'Nutrition' },
  { id: 'sans-sucre', name: 'Pas de sucre ajouté', icon: 'apple', color: VERT, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Nutrition' },

  // ── Sommeil ──
  { id: 'coucher-tot', name: 'Se coucher avant 23 h', icon: 'moon', color: VIOLET, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Sommeil' },
  { id: 'sans-ecran', name: 'Pas d’écran le soir', icon: 'moon', color: VIOLET, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Sommeil' },
  /* Les deux modèles ci-dessus sont des RÈGLES (une limite qu'on tient ou non) ;
     celui-ci est une SÉQUENCE. D'où les étapes, et l'absence de doublon malgré
     la catégorie commune. */
  { id: 'routine-soir', name: 'Routine du soir', icon: 'moon', color: VIOLET, frequency: QUOTIDIEN, tracking: etapes('Préparer le lendemain', 'Ranger la cuisine', 'Lecture au calme'), category: 'Sommeil' },

  // ── Esprit ──
  { id: 'meditation', name: 'Méditation', icon: 'sun', color: ACCENT, frequency: QUOTIDIEN, tracking: chrono(10), category: 'Esprit' },
  { id: 'gratitude', name: 'Journal de gratitude', icon: 'pen', color: ACCENT, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Esprit' },
  { id: 'respiration', name: 'Cohérence cardiaque', icon: 'sun', color: ACCENT, frequency: QUOTIDIEN, tracking: chrono(5), category: 'Esprit' },

  /* ── Bien-être ──
     Volontairement distincte de « Santé » (le corps, mesurable) et d'« Esprit »
     (la pratique mentale) : ce qu'on s'accorde à soi. Rien ici ne double un
     modèle existant — « Pas d'écran le soir » couvre déjà le coucher, d'où la
     pause de MIDI plutôt qu'une seconde règle d'écran. */
  { id: 'air-libre', name: 'Prendre l’air', icon: 'sun', color: VIOLET, frequency: QUOTIDIEN, tracking: chrono(20), category: 'Bien-être' },
  { id: 'douche-froide', name: 'Douche froide', icon: 'droplet', color: VIOLET, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Bien-être' },
  { id: 'pause-dejeuner', name: 'Vraie pause déjeuner', icon: 'apple', color: VIOLET, frequency: SEMAINE, tracking: OUI_NON, category: 'Bien-être' },
  { id: 'temps-pour-soi', name: 'Temps pour soi', icon: 'sparkles', color: VIOLET, frequency: QUOTIDIEN, tracking: chrono(30), category: 'Bien-être' },
  /* Le seul recoupement assumé du catalogue : « Grand verre d'eau » côtoie le
     modèle « Boire de l'eau ». Ce n'est pas le même geste — l'un est une étape
     du lever, l'autre un objectif à tenir sur la journée entière — et les deux
     approches s'excluent en pratique, l'utilisateur choisissant l'une ou l'autre. */
  { id: 'routine-matin', name: 'Routine du matin', icon: 'sun', color: VIOLET, frequency: QUOTIDIEN, tracking: etapes('Grand verre d’eau', 'S’étirer', 'Trois objectifs du jour'), category: 'Bien-être' },

  // ── Apprentissage ──
  { id: 'lecture', name: 'Lecture', icon: 'book', color: BLEU, frequency: QUOTIDIEN, tracking: quantite('pages', 20), category: 'Apprentissage' },
  { id: 'langue', name: 'Langue étrangère', icon: 'book', color: BLEU, frequency: QUOTIDIEN, tracking: chrono(15), category: 'Apprentissage' },

  // ── Travail ──
  { id: 'concentration', name: 'Session de concentration', icon: 'target', color: BLEU, frequency: SEMAINE, tracking: chrono(50), category: 'Travail' },
  { id: 'inbox-zero', name: 'Boîte mail à zéro', icon: 'layers', color: BLEU, frequency: SEMAINE, tracking: OUI_NON, category: 'Travail' },

  // ── Créativité ──
  { id: 'ecriture', name: 'Écriture', icon: 'pen', color: AMBRE, frequency: QUOTIDIEN, tracking: quantite('mots', 500), category: 'Créativité' },
  { id: 'musique', name: 'Instrument de musique', icon: 'music', color: AMBRE, frequency: LUN_MER_VEN, tracking: chrono(20), category: 'Créativité' },

  // ── Maison ──
  { id: 'lit', name: 'Faire son lit', icon: 'home', color: AMBRE, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Maison' },
  { id: 'rangement', name: 'Ranger 10 minutes', icon: 'home', color: AMBRE, frequency: QUOTIDIEN, tracking: chrono(10), category: 'Maison' },

  // ── Finances & Social ──
  { id: 'depenses', name: 'Noter ses dépenses', icon: 'wallet', color: VERT, frequency: QUOTIDIEN, tracking: OUI_NON, category: 'Finances' },
  { id: 'proches', name: 'Appeler un proche', icon: 'user', color: VIOLET, frequency: DIMANCHE, tracking: OUI_NON, category: 'Social' },
];

/** Catégories réellement portées par les modèles, dans l'ordre du catalogue —
 *  alimente le filtre de la galerie. Volontairement dérivé plutôt que listé à la
 *  main : ajouter un modèle d'une nouvelle catégorie suffit à l'y faire
 *  apparaître, sans seconde liste à tenir à jour. */
export const TEMPLATE_CATEGORIES: readonly string[] = [
  ...new Set(HABIT_TEMPLATES.map((t) => t.category)),
];
