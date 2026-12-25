import { describe, it, expect } from 'vitest';
import { isHabitDueOn, dayKey, describeFrequency, msUntilNextDay, nextDueDate } from './frequency.ts';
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

describe('nextDueDate', () => {
  it('compte le jour de départ, puis passe au suivant prévu', () => {
    expect(nextDueDate({ type: 'DAILY' }, monday)).toEqual(monday);
    expect(nextDueDate({ type: 'SPECIFIC_DAYS', days: [1] }, monday)).toEqual(monday);
    expect(nextDueDate({ type: 'SPECIFIC_DAYS', days: [1, 3] }, sunday)).toEqual(monday);
    expect(nextDueDate({ type: 'SPECIFIC_DAYS', days: [] }, monday)).toBeNull();
  });
});
