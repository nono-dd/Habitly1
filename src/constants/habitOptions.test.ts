import { describe, it, expect } from 'vitest';
import { HABIT_PALETTE, HABIT_COLORS } from './habitOptions.ts';

/** `--color-on-color` (design-system/tokens.css) : le texte posé sur un aplat. */
const ENCRE = '#17191F';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('HABIT_PALETTE', () => {
  it('garde le texte lisible sur chaque aplat (WCAG AA, 4,5:1)', () => {
    for (const { hex, name } of HABIT_PALETTE) {
      const contraste = (luminance(hex) + 0.05) / (luminance(ENCRE) + 0.05);
      expect(contraste, name).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('n’a pas de doublon', () => {
    expect(new Set(HABIT_COLORS).size).toBe(HABIT_COLORS.length);
  });
});
