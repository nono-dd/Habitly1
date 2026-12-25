import { describe, it, expect } from 'vitest';
import { parseGoalPhrase, type GoalPhrase } from './goalPhrase.ts';

const AUJOURD_HUI = new Date(2026, 7, 12, 10, 30); // mercredi 12 août 2026

function lire(phrase: string, ignored?: string[]): Omit<GoalPhrase, 'found'> {
  const { found: _found, ...reste } = parseGoalPhrase(phrase, AUJOURD_HUI, ignored);
  return reste;
}

describe('parseGoalPhrase — phrases complètes', () => {
  it.each<[string, Omit<GoalPhrase, 'found'>]>([
    ['Courir un semi-marathon en mai', { title: 'Courir un semi-marathon', targetDate: '2027-05-31' }],
    ['lire 12 livres en 6 mois', { title: 'Lire 12 livres', targetDate: '2027-02-12', amount: { unit: 'livres', start: 0, target: 12 } }],
    ['Économiser 1 000 € avant Noël', { title: 'Économiser 1 000 €', targetDate: '2026-12-24', amount: { unit: '€', start: 0, target: 1000 } }],
    ['Perdre 5 kg avant l’été', { title: 'Perdre 5 kg', targetDate: '2027-06-20', amount: { unit: 'kg', delta: -5 } }],
    ['D’ici juin, passer de 80 à 72,5 kg', { title: 'Passer de 80 à 72,5 kg', targetDate: '2027-06-01', amount: { unit: 'kg', start: 80, target: 72.5 } }],
    ['Apprendre le piano', { title: 'Apprendre le piano' }],
  ])('%s', (phrase, attendu) => {
    expect(lire(phrase)).toEqual(attendu);
  });
});

describe('parseGoalPhrase — échéance', () => {
  it.each([
    ['le 15 mai', '2027-05-15'],
    ['avant le 1er septembre', '2026-09-01'],
    ['pour le samedi 3 octobre 2026', '2026-10-03'],
    ['avant le 15/05/2028', '2028-05-15'],
    ['avant octobre', '2026-09-30'],
    ['d\'ici fin octobre', '2026-10-31'],
    ['mi-novembre', '2026-11-15'],
    ['en mars 2028', '2028-03-31'],
    ['en août', '2026-08-31'],
    ['dans 10 jours', '2026-08-22'],
    ['d’ici 3 semaines', '2026-09-02'],
    ['en un an', '2027-08-12'],
    ['cette année', '2026-12-31'],
    ['avant la fin de l’année', '2026-12-31'],
    ['l’année prochaine', '2027-12-31'],
    ['en 2027', '2027-12-31'],
    ['avant 2027', '2026-12-31'],
    ['d’ici fin 2028', '2028-12-31'],
    ['ce mois-ci', '2026-08-31'],
    ['le mois prochain', '2026-09-30'],
    ['pour la rentrée', '2026-09-01'],
  ])('« %s »', (mots, date) => {
    expect(lire(`Apprendre le piano ${mots}`)).toEqual({ title: 'Apprendre le piano', targetDate: date });
  });

  it.each([
    'Finir le projet en mai 2020', // passé
    'Finir avant le 31 juin', // n'existe pas
    'Écrire en un an et demi',
    'Lire Mars et la suite',
    'Partir 3 semaines au Japon',
  ])('ne devine pas : %s', (phrase) => {
    expect(lire(phrase)).toEqual({ title: phrase });
  });
});

describe('parseGoalPhrase — chiffre à atteindre', () => {
  it.each([
    ['Atteindre 70 kg', { unit: 'kg', target: 70 }],
    ['Peser soixante kilos', { unit: 'kg', target: 60 }],
    ['Prendre 3 kg de muscle', { unit: 'kg', delta: 3 }],
    ['Avoir 1000 abonnés', { unit: 'abonnés', target: 1000 }],
    ['Gagner 1000 abonnés', { unit: 'abonnés', start: 0, target: 1000 }],
    ['Visiter 5 pays', { unit: 'pays', start: 0, target: 5 }],
    ['Économiser 50000 FCFA', { unit: 'FCFA', start: 0, target: 50000 }],
    ['Passer de 10 à 0 cigarettes par jour', { unit: 'cigarettes', start: 10, target: 0 }],
    ['Courir le 10 km de 60 à 50 minutes', { unit: 'min', start: 60, target: 50 }],
  ])('%s', (phrase, amount) => {
    expect(lire(phrase)).toEqual({ title: phrase, amount });
  });

  it.each([
    'Écrire un livre',
    'Courir un 10 km',
    'Courir un trail de 30 km',
    'Courir 10 km en 50 minutes',
    'Fêter mes 30 ans',
    'Tester 10 nouvelles recettes',
    'Réussir le bac 2027',
    'Dormir 8 heures',
    'Travailler de 7 à 9 heures',
  ])('ne devine pas : %s', (phrase) => {
    expect(lire(phrase)).toEqual({ title: phrase });
  });

  it('un rythme se suit avec une habitude, pas avec un chiffre', () => {
    expect(lire('Lire 20 pages par jour pendant 3 mois')).toEqual({
      title: 'Lire 20 pages par jour',
      targetDate: '2026-11-12',
      rhythm: 'par jour',
    });
    expect(lire('Courir 3 fois par semaine').rhythm).toBe('3 fois par semaine');
  });
});

describe('parseGoalPhrase — mots reconnus', () => {
  it('sont rendus tels qu’écrits, dans leur ordre', () => {
    expect(parseGoalPhrase('En mai, lire Douze livres', AUJOURD_HUI).found).toEqual([
      { kind: 'date', words: 'En mai' },
      { kind: 'amount', words: 'Douze livres' },
    ]);
  });

  it('ignorés, ils retournent au titre', () => {
    expect(lire('Lire 12 livres en mai', ['En mai', '12 livres'])).toEqual({ title: 'Lire 12 livres en mai' });
  });

  it('une phrase faite de sa seule échéance garde un titre', () => {
    expect(lire('en mai').title).toBe('En mai');
    expect(parseGoalPhrase('', AUJOURD_HUI)).toEqual({ title: '', found: [] });
  });
});
