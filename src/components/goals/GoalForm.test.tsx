// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Goal, Habit } from '../../db/types.ts';
import type { GoalDraft } from '../../hooks/useGoals.ts';

/**
 * Formulaire de création/édition d'objectif, calqué sur HabitForm — mêmes
 * risques : dates cible < début non bloquées, ou un objectif QUALITATIVE créé
 * sans habitude liée (rendrait la fiche Détail inutilisable, cf.
 * GoalDetailScreen qui suppose `linkedHabit`).
 */

const etat = vi.hoisted(() => ({ habits: [] as unknown[] }));
vi.mock('../../hooks/useHabits.ts', () => ({ useActiveHabits: () => etat.habits }));

import { GoalForm } from './GoalForm.tsx';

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

afterEach(cleanup);

describe('GoalForm — création', () => {
  it('bloque l’envoi tant que le titre est vide', async () => {
    etat.habits = [];
    const onSubmit = vi.fn();
    render(<GoalForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveProperty('textContent', 'Donne un titre à ton objectif.');
  });

  it('bloque l’envoi si la date cible précède la date de début', async () => {
    etat.habits = [];
    const onSubmit = vi.fn();
    render(<GoalForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    setInput(screen.getByPlaceholderText('ex. Courir un semi-marathon'), 'Perdre 5 kg');
    setInput(screen.getByLabelText('Début'), '2026-06-01');
    setInput(screen.getByLabelText('Date cible'), '2026-01-01');

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('La date cible doit être après la date de début.')).toBeTruthy();
  });

  it('QUALITATIVE sans habitude sélectionnée bloque l’envoi', async () => {
    etat.habits = [habit()];
    const onSubmit = vi.fn();
    render(<GoalForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    setInput(screen.getByPlaceholderText('ex. Courir un semi-marathon'), 'Méditer souvent');
    setInput(screen.getByLabelText('Début'), '2026-01-01');
    setInput(screen.getByLabelText('Date cible'), '2026-12-31');
    await act(async () => {
      screen.getByText('Habitude liée').click();
    });

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Sélectionne une habitude.')).toBeTruthy();

    await act(async () => {
      screen.getByText('Méditation').click(); // sélectionne l'habitude proposée
    });
    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const draft = onSubmit.mock.calls[0]![0] as GoalDraft;
    expect(draft.tracking).toEqual({ type: 'QUALITATIVE', habitId: 'h1' });
  });

  it('MILESTONES valide envoie le brouillon complet, titre nettoyé', async () => {
    etat.habits = [];
    const onSubmit = vi.fn();
    render(<GoalForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    setInput(screen.getByPlaceholderText('ex. Courir un semi-marathon'), '  Semi-marathon  ');
    setInput(screen.getByLabelText('Début'), '2026-01-01');
    setInput(screen.getByLabelText('Date cible'), '2026-12-31');

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const draft = onSubmit.mock.calls[0]![0] as GoalDraft;
    expect(draft.title).toBe('Semi-marathon');
    expect(draft.tracking).toEqual({ type: 'MILESTONES' });
    expect(draft.priority).toBe('medium');
  });
});

describe('GoalForm — édition', () => {
  const goal: Goal = {
    id: 'g1',
    title: 'Semi-marathon',
    description: '',
    category: '',
    startDate: '2026-01-01',
    targetDate: '2026-12-31',
    priority: 'high',
    tracking: { type: 'MILESTONES' },
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('propose « Abandonner » et l’appelle après confirmation', async () => {
    etat.habits = [];
    const onAbandon = vi.fn();
    render(<GoalForm goal={goal} onSubmit={vi.fn()} onAbandon={onAbandon} onCancel={vi.fn()} />);

    expect(screen.getByDisplayValue('Semi-marathon')).toBeTruthy();

    await act(async () => {
      screen.getByText('Abandonner l’objectif').click();
    });
    expect(screen.getByRole('alertdialog')).toBeTruthy();

    await act(async () => {
      screen.getByText('Abandonner').click();
    });
    expect(onAbandon).toHaveBeenCalledTimes(1);
  });
});

/** Simule une frappe/sélection complète (React contrôle la valeur via `onChange`). */
function setInput(el: HTMLElement, value: string) {
  const input = el as HTMLInputElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
