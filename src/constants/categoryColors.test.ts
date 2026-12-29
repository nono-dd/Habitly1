import { expect, it } from 'vitest';
import { CATEGORY_COLORS, categoryColor, habitTint } from './categoryColors.ts';
import { CATEGORY_SUGGESTIONS, HABIT_COLORS } from './habitOptions.ts';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

it('chaque catégorie proposée a sa teinte, différente des autres', () => {
  expect(Object.keys(CATEGORY_COLORS).sort()).toEqual([...CATEGORY_SUGGESTIONS].sort());
  expect(new Set(Object.values(CATEGORY_COLORS)).size).toBe(CATEGORY_SUGGESTIONS.length);
});

it('l’icône à l’encre reste lisible sur chaque teinte', () => {
  for (const [name, hex] of Object.entries(CATEGORY_COLORS)) {
    expect((luminance(hex) + 0.05) / (luminance('#0a1240') + 0.05), name).toBeGreaterThanOrEqual(4.5);
  }
});

it('une catégorie écrite à la main garde sa teinte ; accents et majuscules ne comptent pas', () => {
  expect(categoryColor('Jardin')).toBe(categoryColor(' jardin '));
  expect(HABIT_COLORS).toContain(categoryColor('Jardin'));
  expect(categoryColor('sante')).toBe(CATEGORY_COLORS.Santé);
});

it('sans catégorie, l’habitude garde sa propre couleur', () => {
  expect(habitTint({ color: '#123456' })).toBe('#123456');
  expect(habitTint({ color: '#123456', category: 'Sport' })).toBe(CATEGORY_COLORS.Sport);
});
