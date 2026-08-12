import { describe, it, expect } from 'vitest';
import { nearestSlot, moveItem, type Slot } from './dragReorder.ts';

/** Grille de `cols` colonnes de cartes 100×100 espacées de 10 px, origine (0,0). */
const grid = (count: number, cols: number): Slot[] =>
  Array.from({ length: count }, (_, i) => ({
    x: (i % cols) * 110,
    y: Math.floor(i / cols) * 110,
    w: 100,
    h: 100,
  }));

describe('nearestSlot', () => {
  it('liste vide : -1', () => {
    expect(nearestSlot([], 50, 50)).toBe(-1);
  });

  it('colonne unique : le centre de la carte vise son propre emplacement', () => {
    const slots = grid(4, 1);
    expect(nearestSlot(slots, 50, 50)).toBe(0);
    expect(nearestSlot(slots, 50, 270)).toBe(2);
  });

  it('colonne unique : glisser vers le bas vise l’emplacement suivant', () => {
    const slots = grid(4, 1);
    expect(nearestSlot(slots, 50, 160)).toBe(1);
  });

  it('grille 2 colonnes : un déplacement horizontal change de colonne, pas de ligne', () => {
    const slots = grid(6, 2); // 0 1 / 2 3 / 4 5
    expect(nearestSlot(slots, 160, 50)).toBe(1);
    expect(nearestSlot(slots, 50, 50)).toBe(0);
  });

  it('grille 2 colonnes : déplacement en diagonale', () => {
    const slots = grid(6, 2);
    expect(nearestSlot(slots, 160, 160)).toBe(3);
  });

  it('grille 3 colonnes : dernière carte de la deuxième ligne', () => {
    const slots = grid(9, 3); // 0 1 2 / 3 4 5 / 6 7 8
    expect(nearestSlot(slots, 270, 160)).toBe(5);
  });

  it('point dans la gouttière : retombe sur l’emplacement le plus proche', () => {
    const slots = grid(6, 2);
    // x=105 est pile entre les deux colonnes, y=52 penche vers la première ligne
    expect([0, 1]).toContain(nearestSlot(slots, 105, 52));
    // décalé de 2 px vers la droite : plus d’ambiguïté
    expect(nearestSlot(slots, 112, 52)).toBe(1);
  });

  it('point hors de la grille : la carte la plus proche, sans débordement d’index', () => {
    const slots = grid(4, 2);
    expect(nearestSlot(slots, -500, -500)).toBe(0);
    expect(nearestSlot(slots, 5000, 5000)).toBe(3);
  });
});

describe('moveItem', () => {
  it('déplace vers l’avant', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('déplace vers l’arrière', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('from === to : liste identique', () => {
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c']);
  });

  it('indices hors bornes : bornés à la liste', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 99)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, -5)).toEqual(['c', 'a', 'b']);
  });

  it('liste vide : liste vide', () => {
    expect(moveItem([], 0, 1)).toEqual([]);
  });

  it('ne mute pas le tableau d’entrée', () => {
    const list = ['a', 'b', 'c'];
    moveItem(list, 0, 2);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});
