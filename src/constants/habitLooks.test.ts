import { describe, it, expect } from 'vitest';
import { guessLook, plainText } from './habitLooks.ts';
import { HABIT_COLORS, HABIT_ICONS } from './habitOptions.ts';

describe('guessLook', () => {
  it.each([
    ['Lire', 'book'],
    ['Boire de l’eau', 'droplet'],
    ['Courir', 'activity'],
    ['Méditer', 'sun'],
    ['Écrire', 'pen'],
    ['Pas d’écran le soir', 'moon'],
    ['Faire mon lit', 'home'],
    ['Pas de sucre', 'apple'],
    ['Cours d’anglais', 'book'],
  ])('%s → %s', (nom, icone) => {
    const { icon, color } = guessLook(nom, []);
    expect(icon).toBe(icone);
    // Une valeur hors des listes ne serait cochée nulle part dans le formulaire.
    expect(HABIT_ICONS).toContain(icon);
    expect(HABIT_COLORS).toContain(color);
  });

  it('ne se laisse pas prendre par un mot qui en contient un autre', () => {
    expect(guessLook('Bateau', []).icon).toBe('sparkles');
    expect(guessLook('Italie', []).icon).toBe('sparkles');
  });

  it('donne une couleur encore libre à un nom inconnu', () => {
    const premiere = guessLook('Xyz', []).color;
    expect(guessLook('Xyz', [premiere]).color).not.toBe(premiere);
    // Palette épuisée : toujours une couleur valable.
    expect(HABIT_COLORS).toContain(guessLook('Xyz', [...HABIT_COLORS]).color);
  });
});

it('plainText retire casse, accents et ligatures', () => {
  expect(plainText('Cœur À L’ÉTÉ')).toBe('coeur a l’ete');
});
