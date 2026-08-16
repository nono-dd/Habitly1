import { describe, it, expect } from 'vitest';
import { HABIT_TEMPLATES, TEMPLATE_CATEGORIES } from './habitTemplates.ts';
import { HABIT_ICONS, HABIT_COLORS, CATEGORY_SUGGESTIONS } from './habitOptions.ts';
import { sanitizeText, HABIT_NAME_MAX_LENGTH, MAX_QUANTITY_VALUE } from '../lib/validation.ts';

/**
 * Le catalogue est de la donnée écrite à la main : rien dans le typage
 * n'empêche un objectif à 0, un jour manquant ou une couleur hors palette. Ces
 * tests tiennent les invariants que `HabitForm` suppose déjà vrais — un modèle
 * doit produire une habitude que le formulaire accepterait telle quelle, sinon
 * il mène à un « Enregistrer » bloqué sans que l'utilisateur ait rien saisi.
 */

describe('HABIT_TEMPLATES — intégrité du catalogue', () => {
  it('a des identifiants uniques', () => {
    const ids = HABIT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('n’a pas deux modèles du même nom (le doublon serait invisible dans la galerie)', () => {
    const names = HABIT_TEMPLATES.map((t) => t.name.trim().toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('n’utilise que des icônes, couleurs et catégories proposées par le formulaire', () => {
    for (const t of HABIT_TEMPLATES) {
      // Sans ça, le modèle appliqué afficherait une sélection vide dans la
      // grille d'icônes / la palette : la valeur existe mais rien n'est coché.
      expect(HABIT_ICONS, t.id).toContain(t.icon);
      expect(HABIT_COLORS, t.id).toContain(t.color);
      expect(CATEGORY_SUGGESTIONS, t.id).toContain(t.category);
    }
  });

  it('a des noms non vides qui survivent au nettoyage du formulaire', () => {
    for (const t of HABIT_TEMPLATES) {
      // `HabitForm` enregistre `sanitizeText(name, …)` : un nom qui se vide ou
      // se tronque à la sauvegarde ne serait pas celui montré dans la galerie.
      expect(sanitizeText(t.name, HABIT_NAME_MAX_LENGTH), t.id).toBe(t.name);
      expect(t.name.length, t.id).toBeGreaterThan(0);
    }
  });

  it('n’a aucune fréquence SPECIFIC_DAYS sans jour, ni jour hors 0-6', () => {
    for (const t of HABIT_TEMPLATES) {
      if (t.frequency.type !== 'SPECIFIC_DAYS') continue;
      expect(t.frequency.days.length, t.id).toBeGreaterThan(0);
      expect(new Set(t.frequency.days).size, t.id).toBe(t.frequency.days.length);
      for (const d of t.frequency.days) expect(d, t.id).toBeGreaterThanOrEqual(0);
      for (const d of t.frequency.days) expect(d, t.id).toBeLessThanOrEqual(6);
    }
  });

  it('a des suivis QUANTITY complets : unité non vide et objectif dans les bornes', () => {
    for (const t of HABIT_TEMPLATES) {
      if (t.tracking.type !== 'QUANTITY') continue;
      expect(t.tracking.unit.trim().length, t.id).toBeGreaterThan(0);
      expect(Number.isFinite(t.tracking.target), t.id).toBe(true);
      expect(t.tracking.target, t.id).toBeGreaterThan(0);
      expect(t.tracking.target, t.id).toBeLessThanOrEqual(MAX_QUANTITY_VALUE);
    }
  });

  it('n’exprime les chronos qu’en minutes ou secondes (seules unités converties)', () => {
    for (const t of HABIT_TEMPLATES) {
      if (t.tracking.type !== 'QUANTITY' || t.tracking.inputMode !== 'timer') continue;
      // `timerTargetMs` ne connaît que 'min' et 's' : toute autre unité serait
      // silencieusement traitée comme des minutes (cf. lib/tracking).
      expect(['min', 's'], t.id).toContain(t.tracking.unit);
    }
  });

  it('a des checklists utilisables : au moins une étape, toutes intitulées', () => {
    for (const t of HABIT_TEMPLATES) {
      if (t.tracking.type !== 'CHECKLIST') continue;
      // Une checklist vide donnerait une habitude validée d'office (cible 0), et
      // une étape sans intitulé serait écartée par `HabitForm` à la sauvegarde.
      expect(t.tracking.items.length, t.id).toBeGreaterThan(0);
      for (const item of t.tracking.items) {
        expect(sanitizeText(item.label, HABIT_NAME_MAX_LENGTH), t.id).toBe(item.label);
        expect(item.label.trim().length, t.id).toBeGreaterThan(0);
      }
    }
  });

  it('a des ids d’étape uniques DANS chaque checklist', () => {
    // C'est par cet id qu'un check-in retient ce qui a été coché : un doublon
    // ferait basculer deux étapes d'un seul clic (cf. `HabitLog.checkedItems`).
    for (const t of HABIT_TEMPLATES) {
      if (t.tracking.type !== 'CHECKLIST') continue;
      const ids = t.tracking.items.map((i) => i.id);
      expect(new Set(ids).size, t.id).toBe(ids.length);
    }
  });

  it('ne préremplit jamais de rappel (la permission de notification se demande après)', () => {
    for (const t of HABIT_TEMPLATES) {
      expect(t, t.id).not.toHaveProperty('reminderTime');
    }
  });

  it('expose exactement les catégories utilisées, sans doublon', () => {
    expect(new Set(TEMPLATE_CATEGORIES).size).toBe(TEMPLATE_CATEGORIES.length);
    expect([...TEMPLATE_CATEGORIES].sort()).toEqual(
      [...new Set(HABIT_TEMPLATES.map((t) => t.category))].sort(),
    );
  });

  it('couvre toutes les combinaisons de suivi que l’app sait faire', () => {
    // La galerie sert aussi de vitrine : si plus aucun modèle n'utilise le
    // chrono, les étapes ou les jours précis, ces fonctions redeviennent
    // invisibles — personne ne va les chercher dans le formulaire.
    const has = (p: (t: (typeof HABIT_TEMPLATES)[number]) => boolean) => HABIT_TEMPLATES.some(p);
    expect(has((t) => t.tracking.type === 'BOOLEAN')).toBe(true);
    expect(has((t) => t.tracking.type === 'QUANTITY' && t.tracking.inputMode === 'manual')).toBe(true);
    expect(has((t) => t.tracking.type === 'QUANTITY' && t.tracking.inputMode === 'timer')).toBe(true);
    expect(has((t) => t.tracking.type === 'CHECKLIST')).toBe(true);
    expect(has((t) => t.frequency.type === 'SPECIFIC_DAYS')).toBe(true);
    expect(has((t) => t.frequency.type === 'DAILY')).toBe(true);
  });
});
