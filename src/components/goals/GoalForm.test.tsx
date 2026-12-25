// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Goal, Habit } from '../../db/types.ts';
import type { GoalDraft } from '../../hooks/useGoals.ts';

/**
 * Formulaire d'objectif : une phrase suffit, ce qu'elle ne dit pas se voit et se
 * corrige, et rien d'incomplet ne part (une habitude non choisie ou un départ
 * oublié rendraient la progression fausse).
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

const AUJOURD_HUI = new Date(2026, 7, 12, 10, 30); // mercredi 12 août 2026

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AUJOURD_HUI);
  etat.habits = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const PHRASE = 'Que veux-tu atteindre ?';

function creer() {
  const onSubmit = vi.fn<(draft: GoalDraft, steps: string[]) => void>();
  render(<GoalForm onSubmit={onSubmit} onCancel={vi.fn()} />);
  return onSubmit;
}
const cliquer = (el: HTMLElement) => act(async () => el.click());
const envoyer = () => cliquer(screen.getByRole('button', { name: 'Créer l’objectif' }));
const valeur = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

describe('GoalForm — création en une phrase', () => {
  it('un titre suffit : trois mois, des étapes à venir', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), '  apprendre le piano  ');
    expect(screen.getByTestId('objectif-resume').textContent).toBe('Pour le 12 novembre 2026');
    await envoyer();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
      {
        title: 'Apprendre le piano',
        description: '',
        category: '',
        startDate: '2026-08-12',
        targetDate: '2026-11-12',
        priority: 'medium',
        tracking: { type: 'MILESTONES' },
      },
      [],
    );
  });

  it('la phrase règle l’échéance et le chiffre', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres en 6 mois');
    expect(valeur('Pour quand ?')).toBe('2027-02-12');
    expect(screen.getByTestId('objectif-resume').textContent).toBe(
      'Pour le 12 février 2027, de 0 à 12 livres',
    );
    await envoyer();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      title: 'Lire 12 livres',
      targetDate: '2027-02-12',
      tracking: { type: 'QUANTITATIVE', unit: 'livres', startValue: 0, targetValue: 12 },
    });
  });

  it('« Perdre 5 kg » demande le départ, puis calcule la cible', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Perdre 5 kg');
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/^Indique d’où tu pars/);
    expect(document.activeElement).toBe(screen.getByLabelText('Tu pars de'));
    expect(screen.getByLabelText('Tu vises').getAttribute('aria-invalid')).toBe('false');

    setInput(screen.getByLabelText('Tu pars de'), '80,3');
    expect(valeur('Tu vises')).toBe('75,3');
    // La suite de la phrase n'efface pas ce qui vient d'être saisi.
    setInput(screen.getByLabelText(PHRASE), 'Perdre 5 kg avant l’été');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      title: 'Perdre 5 kg',
      targetDate: '2027-06-20',
      tracking: { type: 'QUANTITATIVE', unit: 'kg', startValue: 80.3, targetValue: 75.3 },
    });
  });

  it('un mot rendu au titre n’est plus interprété', async () => {
    creer();
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres en mai');
    await cliquer(screen.getByRole('button', { name: 'Ne pas interpréter « en mai »' }));
    expect(screen.getByText('Lire 12 livres en mai')).toBeTruthy();
    expect(valeur('Pour quand ?')).toBe('2026-11-12');
  });

  it('un réglage à la main prime, jusqu’à ce qu’on en écrive un autre', async () => {
    creer();
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres en mai');
    await cliquer(screen.getByRole('button', { name: '1 an' }));
    expect(valeur('Pour quand ?')).toBe('2027-08-12');
    expect(screen.queryByRole('button', { name: 'Ne pas interpréter « en mai »' })).toBeNull();
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres en juin');
    expect(valeur('Pour quand ?')).toBe('2027-06-30');
  });

  it('un exemple remplit la phrase', async () => {
    creer();
    await cliquer(screen.getByRole('button', { name: 'Courir un semi-marathon en mai' }));
    expect(valeur(PHRASE)).toBe('Courir un semi-marathon en mai');
    expect(screen.queryByRole('group', { name: 'Exemples' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText(PHRASE));
  });
});

describe('GoalForm — ce qui manque', () => {
  it('sans titre, rien ne part et le champ est désigné', async () => {
    const onSubmit = creer();
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Donne un titre à ton objectif.');
  });

  it('une échéance avant le début est refusée', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Apprendre le piano');
    setInput(screen.getByLabelText('Pour quand ?'), '2026-01-01');
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Choisis une date après le début (12 août 2026).');
  });

  it('un départ vide n’est pas zéro, et viser son départ n’a pas de sens', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Rembourser mon prêt');
    await cliquer(screen.getByRole('button', { name: 'Un chiffre' }));
    setInput(screen.getByLabelText('Tu vises'), '0');
    setInput(screen.getByLabelText('De quoi ?'), '€');
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    setInput(screen.getByLabelText('Tu pars de'), '0');
    expect(screen.getByRole('alert').textContent).toMatch(/^Tu vises déjà ton point de départ/);
    setInput(screen.getByLabelText('Tu pars de'), '-1 500');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0].tracking).toEqual({
      type: 'QUANTITATIVE', unit: '€', startValue: -1500, targetValue: 0,
    });
  });

  it('une habitude à lier doit être choisie', async () => {
    etat.habits = [habit()];
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Méditer tous les jours pendant 3 mois');
    expect(screen.getByText(/est un rythme/)).toBeTruthy();
    await cliquer(screen.getByRole('button', { name: 'Une habitude' }));
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Choisis l’habitude à suivre.');

    await cliquer(screen.getByRole('button', { name: 'Méditation' }));
    await envoyer();
    expect(onSubmit.mock.calls[0]![0].tracking).toEqual({ type: 'QUALITATIVE', habitId: 'h1' });
  });
});

describe('GoalForm — premières étapes', () => {
  it('partent avec l’objectif, sans les lignes vides', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Courir un semi-marathon');
    setInput(screen.getByLabelText('Étape 2'), ' Courir 10 km ');
    await envoyer();
    expect(onSubmit.mock.calls[0]![1]).toEqual(['Courir 10 km']);
  });

  it('ne partent pas si l’objectif se mesure autrement', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Courir');
    setInput(screen.getByLabelText('Étape 1'), 'Courir 10 km');
    setInput(screen.getByLabelText(PHRASE), 'Courir 100 km');
    await envoyer();
    expect(onSubmit.mock.calls[0]![1]).toEqual([]);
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

  it('le titre n’est plus une phrase : renommer ne change ni la date ni le suivi', async () => {
    const onSubmit = vi.fn<(draft: GoalDraft, steps: string[]) => void>();
    const tracking = { type: 'QUANTITATIVE' as const, unit: 'kg', startValue: 80, targetValue: 72.5 };
    render(<GoalForm goal={{ ...goal, tracking }} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect([valeur('Tu pars de'), valeur('Tu vises'), valeur('De quoi ?')]).toEqual(['80', '72,5', 'kg']);
    setInput(screen.getByLabelText('Titre'), 'Lire 12 livres en mai');
    await cliquer(screen.getByRole('button', { name: 'Enregistrer' }));
    const { id: _id, status: _status, createdAt: _createdAt, ...champs } = goal;
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
      { ...champs, title: 'Lire 12 livres en mai', tracking },
      [],
    );
  });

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
