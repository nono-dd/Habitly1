import type { Habit } from '../db/types.ts';
import { plainText } from './habitLooks.ts';
import { HABIT_COLORS } from './habitOptions.ts';

/**
 * Une teinte par catégorie, toutes différentes, prises dans la palette de l'app ou
 * accordées à elle. Comme la palette, chacune porte une icône à l'encre sans perdre en
 * lisibilité (vérifié par categoryColors.test.ts).
 */
export const CATEGORY_COLORS: Readonly<Record<string, string>> = {
  Santé: '#5DB9F5',
  Sport: '#FF7F73',
  Nutrition: '#9BD14F',
  Sommeil: '#B79BFF',
  Esprit: '#8396FF',
  'Bien-être': '#F58BC0',
  Apprentissage: '#45CFA8',
  Travail: '#A3AEC2',
  Finances: '#3FC4DB',
  Social: '#E58CF2',
  Famille: '#D9B08C',
  Maison: '#F6C445',
  Créativité: '#FF9A52',
};

const BY_NAME = new Map(Object.entries(CATEGORY_COLORS).map(([name, color]) => [plainText(name), color]));

/** Une catégorie écrite à la main garde toujours la même teinte, tirée de son nom. */
export function categoryColor(category: string): string {
  const name = plainText(category.trim());
  const known = BY_NAME.get(name);
  if (known) return known;
  let sum = 0;
  for (const c of name) sum = (sum * 31 + c.codePointAt(0)!) % 9973;
  return HABIT_COLORS[sum % HABIT_COLORS.length]!;
}

/** La teinte d'une habitude : celle de sa catégorie, sinon la sienne. */
export const habitTint = (habit: Pick<Habit, 'color' | 'category'>): string =>
  habit.category?.trim() ? categoryColor(habit.category) : habit.color;
