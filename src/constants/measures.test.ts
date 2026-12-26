import { describe, it, expect } from 'vitest';
import { goalMeasures, habitMeasures, measureLabel, obviousMeasure, stepTarget, withMeasures } from './measures.ts';

const units = (name: string) => habitMeasures(name).map((m) => m.unit);

describe('measures — ce que le nom dit de la mesure', () => {
  it('propose les unités qui vont avec le nom', () => {
    expect(units('Boire de l’eau')).toEqual(['L', 'verres']);
    expect(units("Boire de l'eau au réveil")).toEqual(['L', 'verres']);
    expect(units('Lecture du soir')).toEqual(['pages', 'min']);
    expect(units('Course à pied')).toEqual(['km', 'min']);
    expect(units('Faire du vélo')).toEqual(['km', 'min']);
    expect(units('Gainage')).toEqual(['s', 'min']);
  });

  it('à défaut, le temps ; ce qu’on évite ne se compte pas', () => {
    for (const name of ['Jouer du piano', 'Crème hydratante', 'Lire moins de mails', 'Faire les courses'])
      expect(units(name), name).toEqual(['min']);
  });

  it('ne prend d’office que ce qui est sans doute possible', () => {
    for (const name of ['Boire de l’eau', "boire plus d'eau", 'Eau', 'Hydratation', 'S’hydrater'])
      expect(obviousMeasure(name), name).toMatchObject({ unit: 'L', target: 2 });
    expect(obviousMeasure('Faire des pompes')).toMatchObject({ unit: 'pompes' });
    for (const name of ['Boire de l’eau au réveil', 'Boire un grand verre d’eau', 'Boire moins d’eau gazeuse', 'Lire', 'Bateau'])
      expect(obviousMeasure(name), name).toBeUndefined();
  });

  it('garde la valeur déjà réglée, et l’unité qu’on ne connaît pas', () => {
    const cuilleres = { mode: 'quantity' as const, unit: 'cuillères', target: 3 };
    const verres = { mode: 'quantity' as const, unit: 'verres', target: 5 };
    expect(withMeasures(habitMeasures('Boire de l’eau'), [verres, cuilleres])).toEqual([
      { mode: 'quantity', unit: 'L', target: 2 }, verres, cuilleres,
    ]);
  });

  it('un objectif part de zéro seulement quand c’est évident', () => {
    expect(goalMeasures('Lire plus de livres')[0]).toEqual({ unit: 'livres', fromZero: true });
    expect(goalMeasures('Perdre du poids')).toEqual([{ unit: 'kg' }]);
    expect(goalMeasures('Rembourser mon prêt')).toEqual([{ unit: '€' }]);
    expect(goalMeasures('Être prêt pour le concours')).toEqual([]);
  });

  it('nomme les unités en toutes lettres', () => {
    expect(['L', 'min', 'pages', 'fois'].map(measureLabel)).toEqual([
      'En litres', 'En minutes', 'En pages', 'En nombre de fois',
    ]);
  });
});

describe('stepTarget', () => {
  it('avance d’un pas adapté à l’unité', () => {
    expect(stepTarget(2, 'L', 1)).toBe(2.5);
    expect(stepTarget(10000, 'pas', -1)).toBe(9000);
    expect(stepTarget(8, 'verres', 1)).toBe(9);
  });
  it('s’affine près de zéro, sans jamais l’atteindre', () => {
    expect(stepTarget(5, 'pages', -1)).toBe(4);
    expect(stepTarget(4, 'pages', 1)).toBe(5);
    expect(stepTarget(0.5, 'L', -1)).toBe(0.25);
    expect(stepTarget(0.25, 'L', -1)).toBeNull();
    expect(stepTarget(1, 'verres', -1)).toBeNull();
  });
});
