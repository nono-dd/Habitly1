import { describe, it, expect } from 'vitest';
import { isHabitDueOn, dayKey, describeEnd, describeFrequency, msUntilNextDay, nextDueDate } from './frequency.ts';
import type { Frequency } from '../db/types.ts';

// 2026-06-29 est un lundi (getDay → 1).
const monday = new Date(2026, 5, 29);
const sunday = new Date(2026, 5, 28);

describe('isHabitDueOn', () => {
  it('DAILY est dû tous les jours', () => {
    expect(isHabitDueOn({ type: 'DAILY' }, monday)).toBe(true);
    expect(isHabitDueOn({ type: 'DAILY' }, sunday)).toBe(true);
  });

  it('SPECIFIC_DAYS est dû uniquement les jours listés', () => {
    const freq: Frequency = { type: 'SPECIFIC_DAYS', days: [1, 3, 5] };
    expect(isHabitDueOn(freq, monday)).toBe(true); // lundi
    expect(isHabitDueOn(freq, sunday)).toBe(false); // dimanche
  });

  it('SPECIFIC_DAYS sans jour n’est jamais dû', () => {
    expect(isHabitDueOn({ type: 'SPECIFIC_DAYS', days: [] }, monday)).toBe(false);
  });
});

describe('dayKey', () => {
  it('formate en yyyy-MM-dd', () => {
    expect(dayKey(monday)).toBe('2026-06-29');
  });
});

describe('msUntilNextDay', () => {
  it('vise juste après minuit local (marge de 1 s incluse)', () => {
    const at = new Date(2026, 5, 29, 23, 0, 0); // 23:00 → 1 h avant minuit
    expect(msUntilNextDay(at)).toBe(60 * 60 * 1000 + 1000);
  });

  it('reste positif même juste avant minuit', () => {
    const at = new Date(2026, 5, 29, 23, 59, 59, 999);
    expect(msUntilNextDay(at)).toBeGreaterThan(0);
  });

  it('le réveil tombe bien le jour suivant', () => {
    const at = new Date(2026, 5, 29, 8, 30);
    const wake = new Date(at.getTime() + msUntilNextDay(at));
    expect(dayKey(wake)).toBe('2026-06-30');
  });
});

describe('describeFrequency', () => {
  it('résume DAILY', () => {
    expect(describeFrequency({ type: 'DAILY' })).toBe('Tous les jours');
  });
  it('résume les jours dans l’ordre lundi→dimanche', () => {
    expect(describeFrequency({ type: 'SPECIFIC_DAYS', days: [0, 1, 5] })).toBe(
      'Lun · Ven · Dim',
    );
  });
});

describe('tous les N jours', () => {
  const freq = { type: 'EVERY_N_DAYS' as const, every: 10, from: '2027-03-20' };

  it('tombe juste malgré le changement d’heure, et jamais avant son départ', () => {
    // Heure d'été le 28 mars 2027.
    expect(isHabitDueOn(freq, new Date(2027, 2, 30))).toBe(true);
    expect(isHabitDueOn(freq, new Date(2027, 2, 29))).toBe(false);
    expect(isHabitDueOn(freq, new Date(2027, 2, 10))).toBe(false);
  });

  it('trouve la date suivante, au-delà d’une semaine', () => {
    expect(dayKey(nextDueDate(freq, new Date(2027, 2, 21))!)).toBe('2027-03-30');
    expect(dayKey(nextDueDate(freq, new Date(2027, 0, 1))!)).toBe('2027-03-20');
  });

  it('se dit simplement', () => {
    expect(describeFrequency(freq)).toBe('Tous les 10 jours');
    expect(describeFrequency({ ...freq, every: 14 })).toBe('Toutes les 2 semaines');
    expect(describeFrequency({ ...freq, every: 7 })).toBe('Toutes les semaines');
    expect(describeFrequency({ type: 'TIMES_PER_MONTH', times: 1 })).toBe('1 fois par mois');
    expect(describeEnd('2027-06-30', '2027-06-30')).toBe('jusqu’au 30 juin');
    expect(describeEnd('2026-06-30', '2027-06-30')).toBe('terminée le 30 juin 2026');
  });
});

describe('nextDueDate', () => {
  it('compte le jour de départ, puis passe au suivant prévu', () => {
    expect(nextDueDate({ type: 'DAILY' }, monday)).toEqual(monday);
    expect(nextDueDate({ type: 'SPECIFIC_DAYS', days: [1] }, monday)).toEqual(monday);
    expect(nextDueDate({ type: 'SPECIFIC_DAYS', days: [1, 3] }, sunday)).toEqual(monday);
    expect(nextDueDate({ type: 'SPECIFIC_DAYS', days: [] }, monday)).toBeNull();
  });
});
