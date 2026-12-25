import { describe, it, expect } from 'vitest';
import { computeAge, isProfileComplete } from './profile.ts';

const ref = new Date(2026, 6, 3); // 3 juillet 2026

describe('computeAge', () => {
  it('années révolues : anniversaire déjà passé cette année', () => {
    expect(computeAge('2000-01-15', ref)).toBe(26);
  });

  it('années révolues : anniversaire pas encore passé cette année', () => {
    expect(computeAge('2000-12-25', ref)).toBe(25);
  });

  it('le jour exact de l’anniversaire compte comme révolu', () => {
    expect(computeAge('2000-07-03', ref)).toBe(26);
  });

  it('null si absente, invalide ou future', () => {
    expect(computeAge(undefined, ref)).toBeNull();
    expect(computeAge('', ref)).toBeNull();
    expect(computeAge('pas-une-date', ref)).toBeNull();
    expect(computeAge('2030-01-01', ref)).toBeNull();
  });
});

describe('isProfileComplete', () => {
  it('vrai dès que le prénom est renseigné, nom et âge facultatifs', () => {
    expect(isProfileComplete({ firstName: 'Alex', lastName: '' })).toBe(true);
    expect(isProfileComplete({ firstName: 'Alex', lastName: 'Durand' })).toBe(true);
    expect(isProfileComplete({ firstName: 'Alex', lastName: 'Durand', birthDate: '2000-01-01' })).toBe(true);
  });

  it('faux si null, ou prénom vide ou blanc', () => {
    expect(isProfileComplete(null)).toBe(false);
    expect(isProfileComplete({ firstName: '', lastName: 'Durand' })).toBe(false);
    expect(isProfileComplete({ firstName: '   ', lastName: 'Durand' })).toBe(false);
  });
});
