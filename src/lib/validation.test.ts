import { describe, it, expect } from 'vitest';
import { subYears, format } from 'date-fns';
import {
  sanitizeText,
  isValidPersonName,
  isValidBirthDate,
  parseQuantity,
  NAME_MAX_LENGTH,
  MAX_QUANTITY_VALUE,
  MAX_AGE_YEARS,
  parseSignedNumber,
} from './validation.ts';

const ref = new Date(2026, 6, 3); // 3 juillet 2026
const isoYearsAgo = (years: number) => format(subYears(ref, years), 'yyyy-MM-dd');

describe('sanitizeText', () => {
  it('compacte les espaces et retire les bords', () => {
    expect(sanitizeText('  Jean   Marc  ', 40)).toBe('Jean Marc');
  });

  it('retire les invisibles, convertit sauts de ligne et tabulations en espaces', () => {
    expect(sanitizeText("Ali​ce", 40)).toBe('Alice');
    expect(sanitizeText('Bob\n\tDupont', 40)).toBe('Bob Dupont');
  });

  it('tronque à la longueur max, sans espace résiduel en fin', () => {
    expect(sanitizeText('a'.repeat(100), 40)).toHaveLength(40);
    expect(sanitizeText('abcd efgh', 5)).toBe('abcd');
  });
});

describe('isValidPersonName', () => {
  it('accepte lettres, accents, tirets, apostrophes, points et espaces', () => {
    expect(isValidPersonName('Alex')).toBe(true);
    expect(isValidPersonName('Jean-Marc')).toBe(true);
    expect(isValidPersonName("O'Neil")).toBe(true);
    expect(isValidPersonName('Éloïse Zäh')).toBe(true);
    expect(isValidPersonName('J. R.')).toBe(true);
  });

  it('refuse vide, blanc, chiffres, symboles et emoji', () => {
    expect(isValidPersonName('')).toBe(false);
    expect(isValidPersonName('   ')).toBe(false);
    expect(isValidPersonName('Alex42')).toBe(false);
    expect(isValidPersonName('<script>')).toBe(false);
    expect(isValidPersonName('Sam 🔥')).toBe(false);
    expect(isValidPersonName('-Sam')).toBe(false); // doit commencer par une lettre
  });

  it('valide après nettoyage (espaces multiples, contrôle)', () => {
    expect(isValidPersonName('  Jean   Marc ')).toBe(true);
    expect(isValidPersonName('a'.repeat(NAME_MAX_LENGTH + 20))).toBe(true); // tronqué puis validé
  });
});

describe('isValidBirthDate', () => {
  it('vide = valide (champ facultatif)', () => {
    expect(isValidBirthDate('', ref)).toBe(true);
  });

  it('accepte une date plausible, bornes incluses', () => {
    expect(isValidBirthDate('2000-03-15', ref)).toBe(true);
    expect(isValidBirthDate('2026-07-03', ref)).toBe(true); // aujourd'hui
  });

  it('refuse futur, avant 1900 et dates invalides', () => {
    expect(isValidBirthDate('2026-07-04', ref)).toBe(false);
    expect(isValidBirthDate('1899-12-31', ref)).toBe(false);
    expect(isValidBirthDate('pas-une-date', ref)).toBe(false);
  });

  it('borne l’âge à MAX_AGE_YEARS : une faute de frappe sur l’année ne passe plus', () => {
    // 1900-01-01 reste dans la fenêtre 1900→aujourd'hui, mais donne 126 ans —
    // c'est justement ce que la borne d'âge doit maintenant intercepter.
    expect(isValidBirthDate('1900-01-01', ref)).toBe(false);
    expect(isValidBirthDate(isoYearsAgo(MAX_AGE_YEARS), ref)).toBe(true); // exactement la borne
    expect(isValidBirthDate(isoYearsAgo(MAX_AGE_YEARS + 1), ref)).toBe(false); // un an de trop
  });
});

describe('parseQuantity', () => {
  it('parse point et virgule', () => {
    expect(parseQuantity('2.5')).toBe(2.5);
    expect(parseQuantity('2,5')).toBe(2.5);
    expect(parseQuantity(' 10 ')).toBe(10);
  });

  it('refuse vide, zéro, négatif, non-numérique et au-delà du plafond', () => {
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity('-3')).toBeNull();
    expect(parseQuantity('abc')).toBeNull();
    expect(parseQuantity('Infinity')).toBeNull();
    expect(parseQuantity(String(MAX_QUANTITY_VALUE + 1))).toBeNull();
  });

  it('accepte 0 seulement pour corriger un total', () => {
    expect(parseQuantity('0', { allowZero: true })).toBe(0);
    expect(parseQuantity('', { allowZero: true })).toBeNull();
    expect(parseQuantity('-1', { allowZero: true })).toBeNull();
  });

  it('accepte exactement le plafond', () => {
    expect(parseQuantity(String(MAX_QUANTITY_VALUE))).toBe(MAX_QUANTITY_VALUE);
  });
});

describe('parseSignedNumber', () => {
  it('distingue un champ vide d’un zéro écrit', () => {
    expect(['', '   ', '0', '-5', '78,5', '1 200', 'abc'].map(parseSignedNumber)).toEqual([null, null, 0, -5, 78.5, 1200, null]);
    expect(parseSignedNumber(String(-MAX_QUANTITY_VALUE - 1))).toBeNull();
  });
});
