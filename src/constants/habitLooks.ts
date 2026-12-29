import type { IconName } from '../components/ui/Icon.tsx';
import { HABIT_PALETTE } from './habitOptions.ts';
import { FAMILY_COLORS } from './habitTemplates.ts';

/**
 * Icône et couleur devinées d'après le nom d'une habitude : sans cela, toutes
 * les habitudes écrites à la main se ressemblent. Mots sans accents ; le premier
 * qui correspond gagne, d'où l'ordre (« musique du soir » reste de la musique).
 */
const LOOKS: readonly [words: RegExp, icon: IconName, family: keyof typeof FAMILY_COLORS][] = [
  [/\b(guitare|piano|violon|batterie|chant|chanter|musique|solfege|instrument)/, 'music', 'Créativité'],
  [/\b(ecran|telephone|dormir|coucher|sommeil|sieste|nuit)/, 'moon', 'Sommeil'],
  [/\b(eau|boire|hydrat|verres?|douche)\b/, 'droplet', 'Santé'],
  [/\b(sport|muscu|pompes?|gainage|corde|abdos?|squats?|fitness|gym|etire|renfo|boxe|escalade)/, 'dumbbell', 'Sport'],
  [/\b(courir|course a pied|course|footing|jogging|velo|nager|natation|tennis|foot|rando)/, 'activity', 'Sport'],
  [/\b(march|promen|\d+ pas\b)/, 'activity', 'Santé'],
  [/\b(fruit|legume|sucre|manger|repas|cuisin|petit.dejeuner|dejeuner|diner|alcool|cafe)/, 'apple', 'Nutrition'],
  [/\b(medit|respir|yoga|coherence|priere|prier|gratitude|calme)/, 'sun', 'Esprit'],
  [/\b(ecri|journal|dessin|peindre|peinture|blog)/, 'pen', 'Créativité'],
  [/\b(lire|lecture|livre|roman|etudi|revis|apprendre|anglais|espagnol|allemand|chinois|langue|cours|vocabulaire)/, 'book', 'Apprentissage'],
  [/\b(argent|depens|budget|epargn|econom)/, 'wallet', 'Finances'],
  [/\b(menage|ranger|rangement|lit|vaisselle|lessive|maison|plantes?|poubelles?)\b/, 'home', 'Maison'],
  [/\b(appeler|parents?|famille|amis?|enfants?|proches?)\b/, 'user', 'Social'],
  [/\b(vitamine|medicament|traitement|creme|dents)/, 'target', 'Santé'],
  [/\b(travail|mails?|projet|coder|code|planifier|concentr)/, 'layers', 'Travail'],
  [/\b(soir|soiree)\b/, 'moon', 'Sommeil'],
  [/\b(matin|matinee|reveil|lever)\b/, 'sun', 'Bien-être'],
];

/** Minuscules, sans accents ni ligatures : « Cœur, été » → « coeur, ete ». */
export function plainText(text: string): string {
  return text
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

/**
 * @param usedColors couleurs déjà prises : un nom inconnu reçoit la première
 *   teinte libre, pour que deux habitudes se distinguent toujours sur l'accueil.
 */
export function guessLook(name: string, usedColors: readonly string[]): { icon: IconName; color: string } {
  const text = plainText(name);
  const look = LOOKS.find(([words]) => words.test(text));
  if (look) return { icon: look[1], color: FAMILY_COLORS[look[2]] };
  const free = HABIT_PALETTE.find((c) => !usedColors.includes(c.hex));
  return { icon: 'sparkles', color: (free ?? HABIT_PALETTE[usedColors.length % HABIT_PALETTE.length]!).hex };
}
