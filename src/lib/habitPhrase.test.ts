import { describe, it, expect } from 'vitest';
import { parseHabitPhrase, type HabitPhrase } from './habitPhrase.ts';

/** Ce qui compte pour l'habitude créée, sans le détail des mots reconnus. */
function lire(phrase: string, ignored?: string[]): Omit<HabitPhrase, 'found'> {
  const { found: _found, ...reste } = parseHabitPhrase(phrase, ignored);
  return reste;
}

const TOUS = [1, 2, 3, 4, 5, 6, 0];
const min = (target: number) => ({ mode: 'duration', target, unit: 'min' });
const qte = (target: number, unit: string) => ({ mode: 'quantity', target, unit });

describe('parseHabitPhrase — phrases complètes', () => {
  it.each([
    ['Lire 20 pages tous les jours à 21h', { name: 'Lire', goal: qte(20, 'pages'), days: TOUS, reminderTime: '21:00' }],
    ['Boire 2 L d’eau', { name: 'Boire de l’eau', goal: qte(2, 'L') }],
    ["boire 1,5 litre d'eau par jour", { name: 'Boire de l’eau', goal: qte(1.5, 'L'), days: TOUS }],
    ['Méditer 10 min à 7h30', { name: 'Méditer', goal: min(10), reminderTime: '07:30' }],
    ['Course 5 km mardi et jeudi', { name: 'Course', goal: qte(5, 'km'), days: [2, 4] }],
    ['Marcher 10 000 pas', { name: 'Marcher', goal: qte(10000, 'pas') }],
    ['Faire 30 min de sport le lundi, mercredi et vendredi', { name: 'Sport', goal: min(30), days: [1, 3, 5] }],
    ['Lire vingt pages d’un roman', { name: 'Lire un roman', goal: qte(20, 'pages') }],
    ['Appeler mes parents le dimanche', { name: 'Appeler mes parents', days: [0] }],
  ])('%s', (phrase, attendu) => {
    expect(lire(phrase)).toEqual(attendu);
  });

  it('un simple nom reste un simple nom', () => {
    expect(parseHabitPhrase('Faire mon lit')).toEqual({ name: 'Faire mon lit', found: [] });
    expect(parseHabitPhrase('')).toEqual({ name: '', found: [] });
  });
});

describe('parseHabitPhrase — jours', () => {
  it.each([
    ['Réviser en semaine', [1, 2, 3, 4, 5]],
    ['Cuisiner le week-end', [6, 0]],
    ['Yoga du lundi au jeudi', [1, 2, 3, 4]],
    ['Yoga du samedi au lundi', [1, 6, 0]],
    ['Courir tous les jours sauf le dimanche', [1, 2, 3, 4, 5, 6]],
    ['Courir sauf le week-end', [1, 2, 3, 4, 5]],
    ['Piano tous les mardis', [2]],
    ['Piano lundi mercredi vendredi', [1, 3, 5]],
  ])('%s', (phrase, days) => {
    expect(lire(phrase).days).toEqual(days);
  });

  it('garde le moment de la journée dans le nom', () => {
    expect(lire('Courir le samedi matin')).toEqual({ name: 'Courir le matin', days: [6] });
  });
});

describe('parseHabitPhrase — heures et durées', () => {
  it.each([
    ['Lire à midi', { name: 'Lire', reminderTime: '12:00' }],
    ['Lire à huit heures', { name: 'Lire', reminderTime: '08:00' }],
    ['Marcher une heure', { name: 'Marcher', goal: min(60) }],
    ['Marcher 1h30', { name: 'Marcher', goal: min(90) }],
    ['Lire une demi-heure', { name: 'Lire', goal: min(30) }],
    ['Lire un quart d’heure', { name: 'Lire', goal: min(15) }],
    ['Gainage 45 secondes', { name: 'Gainage', goal: { mode: 'duration', target: 45, unit: 's' } }],
  ])('%s', (phrase, attendu) => {
    expect(lire(phrase)).toEqual(attendu);
  });

  it.each(['Se coucher avant 23 h', 'Travailler de 8h à 10h', 'Lire à 27h'])(
    'ne prend pas pour un réglage : %s',
    (phrase) => {
      expect(parseHabitPhrase(phrase)).toEqual({ name: phrase, found: [] });
    },
  );
});

describe('parseHabitPhrase — prudence', () => {
  it('ne transforme jamais un rythme hebdomadaire en objectif du jour', () => {
    for (const rythme of ['2 à 3 fois par semaine', '10 fois par semaine', '20 km par semaine', '20 km chaque semaine', '2 à 3 fois par mois', 'tous les 2 mois', '3 fois par an']) {
      const lu = parseHabitPhrase(`Courir ${rythme}`);
      expect(lu.unsupported, rythme).toBe(rythme);
      expect(lu.goal, rythme).toBeUndefined();
      expect(lu.days, rythme).toBeUndefined();
      expect(lu.name, rythme).toBe(`Courir ${rythme}`); // rien n'est perdu
    }
  });

  it('« 2 fois par jour » est bien un objectif du jour', () => {
    expect(lire('Me brosser les dents 2 fois par jour')).toEqual({
      name: 'Me brosser les dents',
      goal: qte(2, 'fois'),
      days: TOUS,
    });
  });

  it('garde la quantité dans le nom quand la retirer le casserait', () => {
    expect(lire('Boire 3 verres de lait').name).toBe('Boire 3 verres de lait');
    expect(lire('Faire 20 pompes')).toEqual({ name: 'Faire 20 pompes', goal: qte(20, 'pompes') });
    expect(lire('10 000 pas')).toEqual({ name: '10 000 pas', goal: qte(10000, 'pas') });
  });

  it('ne laisse jamais une phrase sans nom', () => {
    expect(lire('tous les jours').name).toBe('Tous les jours');
  });

  it('ignore les nombres sans unité connue et les objectifs hors bornes', () => {
    expect(parseHabitPhrase('Manger 5 fruits et légumes').found).toEqual([]);
    expect(lire('Marcher 900 000 pas').goal).toBeUndefined();
    expect(lire('Boire 0 L').goal).toBeUndefined();
  });

  it('ne coupe pas un mot qui ressemble à une unité ou à un jour', () => {
    expect(lire('Pas de sucre').goal).toBeUndefined();
    expect(lire('Ranger 2 lampes')).toEqual({ name: 'Ranger 2 lampes' });
  });
});

describe('parseHabitPhrase — annulation', () => {
  it('rapporte les mots exacts, et les rend au nom une fois ignorés', () => {
    const phrase = 'Lire 20 pages le lundi';
    expect(parseHabitPhrase(phrase).found).toEqual([
      { kind: 'goal', words: '20 pages' },
      { kind: 'days', words: 'le lundi' },
    ]);
    expect(lire(phrase, ['20 PAGES'])).toEqual({ name: 'Lire 20 pages', days: [1] });
    expect(lire(phrase, ['20 pages', 'le lundi'])).toEqual({ name: phrase });
  });
});

describe('parseHabitPhrase — par mois, tous les tant de jours', () => {
  it.each([
    ['Ranger le garage 1 fois par mois', { name: 'Ranger le garage', monthly: 1 }],
    ['Appeler mamie deux fois par mois à 18h', { name: 'Appeler mamie', monthly: 2, reminderTime: '18:00' }],
    ['Trier mes papiers tous les mois', { name: 'Trier mes papiers', monthly: 1 }],
    ['Arroser les plantes tous les 3 jours', { name: 'Arroser les plantes', every: 3 }],
    ['Arroser une fois tous les trois jours', { name: 'Arroser', every: 3 }],
    ['Courir 5 km un jour sur deux', { name: 'Courir', every: 2, goal: qte(5, 'km') }],
    ['Changer les draps toutes les 2 semaines', { name: 'Changer les draps', every: 14 }],
    ['Changer les draps tous les quinze jours', { name: 'Changer les draps', every: 14 }],
    ['Changer les draps toutes les deux semaines le samedi', { name: 'Changer les draps', every: 14, days: [6] }],
    ['Faire le ménage chaque semaine', { name: 'Faire le ménage', times: 1 }],
    ['Faire le ménage chaque semaine le samedi', { name: 'Faire le ménage', days: [6] }],
  ])('%s', (phrase, attendu) => {
    expect(lire(phrase)).toEqual(attendu);
  });

  it('un jour en trop reste dans le nom, et les mots se rendent', () => {
    expect(lire('Dîner en famille une fois par mois le dimanche')).toEqual({
      name: 'Dîner en famille le dimanche',
      monthly: 1,
    });
    expect(lire('Arroser tous les 3 jours', ['tous les 3 jours'])).toEqual({ name: 'Arroser tous les 3 jours' });
  });
});

describe('parseHabitPhrase — tant de fois par semaine', () => {
  it.each([
    ['Courir 3 fois par semaine', { name: 'Courir', times: 3 }],
    ['Courir trois fois par semaine à 18h', { name: 'Courir', times: 3, reminderTime: '18:00' }],
    ['Yoga 2x/semaine', { name: 'Yoga', times: 2 }],
    ['Piscine une fois par semaine', { name: 'Piscine', times: 1 }],
    ['Musculation 4 séances par semaine', { name: 'Musculation', times: 4 }],
    ['Courir 5 km 3 fois par semaine', { name: 'Courir', times: 3, goal: qte(5, 'km') }],
    ['Méditer 10 minutes 5 jours par semaine', { name: 'Méditer', times: 5, goal: min(10) }],
    ['Lire 7 fois par semaine', { name: 'Lire', days: TOUS }],
  ])('%s', (phrase, attendu) => {
    expect(lire(phrase)).toEqual(attendu);
  });

  it('les jours nommés l’emportent quand le compte est bon', () => {
    expect(lire('Sport 3 fois par semaine : lundi, mercredi et vendredi')).toEqual({ name: 'Sport', days: [1, 3, 5] });
  });

  it('ne tranche pas une contradiction : les jours restent dans le nom', () => {
    expect(lire('Sport 3 fois par semaine le lundi')).toEqual({ name: 'Sport le lundi', times: 3 });
  });

  it('rendu au nom, il n’est pas relu comme « 3 fois par jour »', () => {
    expect(parseHabitPhrase('Courir 3 fois par semaine', ['3 fois par semaine'])).toEqual({
      name: 'Courir 3 fois par semaine',
      found: [],
    });
  });
});
