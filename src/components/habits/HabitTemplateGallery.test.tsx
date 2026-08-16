// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Habit } from '../../db/types.ts';

/**
 * Galerie de modèles — première étape de la création. Ce qui compte ici : un
 * modèle ne crée RIEN par lui-même (il ouvre le formulaire prérempli), et la
 * garde anti-doublon tient, sans quoi retaper deux fois le même modèle produit
 * deux habitudes homonymes aux séries séparées.
 */
const etat = vi.hoisted(() => ({ habits: [] as unknown[] }));

vi.mock('../../hooks/useHabits.ts', () => ({ useAllHabits: () => etat.habits }));

import { HabitTemplateGallery } from './HabitTemplateGallery.tsx';
import { HABIT_TEMPLATES } from '../../constants/habitTemplates.ts';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Méditation',
  icon: 'sun',
  color: '#7C8BFF',
  frequency: { type: 'DAILY' },
  tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z',
  archived: false,
  activeTimerStartedAt: null,
  ...over,
});

function afficher(props: Partial<Parameters<typeof HabitTemplateGallery>[0]> = {}) {
  const handlers = { onPick: vi.fn(), onScratch: vi.fn(), onCancel: vi.fn(), ...props };
  render(<HabitTemplateGallery {...handlers} />);
  return handlers;
}

beforeEach(() => {
  etat.habits = [];
});
afterEach(cleanup);

describe('HabitTemplateGallery', () => {
  it('affiche tous les modèles et « Partir de zéro »', () => {
    afficher();
    expect(screen.getByText('Partir de zéro')).toBeTruthy();
    for (const t of HABIT_TEMPLATES) expect(screen.getByText(t.name), t.id).toBeTruthy();
  });

  it('un modèle choisi remonte tel quel, sans rien créer', async () => {
    const { onPick, onScratch } = afficher();

    await act(async () => {
      screen.getByLabelText('Utiliser le modèle Méditation').click();
    });

    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(HABIT_TEMPLATES.find((t) => t.id === 'meditation'));
    expect(onScratch).not.toHaveBeenCalled();
  });

  it('« Partir de zéro » n’envoie aucun modèle', async () => {
    const { onPick, onScratch } = afficher();

    await act(async () => {
      screen.getByText('Partir de zéro').click();
    });

    expect(onScratch).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('le filtre de catégorie ne laisse que les modèles de cette catégorie', async () => {
    afficher();
    expect(screen.getByText('Lecture')).toBeTruthy();

    await act(async () => {
      screen.getByText('Sommeil').click();
    });

    // « Se coucher avant 23 h » est en Sommeil, « Lecture » en Apprentissage.
    expect(screen.getByText('Se coucher avant 23 h')).toBeTruthy();
    expect(screen.queryByText('Lecture')).toBeNull();
  });

  it('un modèle dont l’habitude existe déjà est marqué et devient inerte', async () => {
    etat.habits = [habit({ name: 'Méditation' })];
    const { onPick } = afficher();

    expect(screen.getByText('Déjà créée')).toBeTruthy();
    // Plus de rôle bouton : ni clic, ni focus clavier possible.
    expect(screen.queryByLabelText('Utiliser le modèle Méditation')).toBeNull();

    await act(async () => {
      screen.getByText('Méditation').click();
    });
    expect(onPick).not.toHaveBeenCalled();
  });

  it('la garde anti-doublon ignore casse et espaces', () => {
    etat.habits = [habit({ name: '  méditation  ' })];
    afficher();
    expect(screen.getByText('Déjà créée')).toBeTruthy();
  });

  it('une habitude ARCHIVÉE bloque aussi son modèle (elle est restaurable)', () => {
    etat.habits = [habit({ name: 'Méditation', archived: true })];
    afficher();
    expect(screen.getByText('Déjà créée')).toBeTruthy();
  });
});
