// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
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
import { leave } from '../../hooks/useUnsavedGuard.ts';
import { LeaveDialog } from '../ui/LeaveDialog.tsx';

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
/** Ouvre (ou referme) la ligne d'un réglage. */
const ouvrir = (label: string) => cliquer(bouton(label));
const bouton = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}`) });
/** Ce qu'affiche la ligne, sans l'ouvrir. */
const ligne = (label: string) => bouton(label).textContent!.slice(label.length).trim();
const valeur = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

describe('GoalForm — création en une phrase', () => {
  it('un titre suffit : trois mois, des étapes à venir', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), '  apprendre le piano  ');
    expect([ligne('Échéance'), ligne('Mesure'), ligne('Priorité')]).toEqual(['12 novembre 2026', 'Des étapes', 'Moyenne']);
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
    expect(ligne('Échéance')).toBe('12 février 2027');
    expect(ligne('Mesure')).toBe('De 0 à 12 livres');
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
    expect(ligne('Mesure')).toBe('À compléter');
    expect(screen.getByText(/^Il manque ton point de départ/)).toBeTruthy(); // dit sans rien ouvrir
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
    await ouvrir('Échéance');
    await cliquer(screen.getByText('Garder « en mai » dans le titre'));
    expect(screen.getByTestId('objectif-apercu').textContent).toBe('Lire 12 livres en mai');
    expect(ligne('Échéance')).toBe('12 novembre 2026');
  });

  it('un réglage à la main prime, jusqu’à ce qu’on en écrive un autre', async () => {
    creer();
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres en mai');
    await ouvrir('Échéance');
    await cliquer(screen.getByRole('button', { name: '1 an' }));
    expect(ligne('Échéance')).toBe('12 août 2027');
    expect(screen.queryByText(/^Garder « en mai »/)).toBeNull();
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres en juin');
    expect(ligne('Échéance')).toBe('30 juin 2027');
  });

  it('priorité, description et début restent réglables', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Apprendre le piano');
    await ouvrir('Priorité');
    await cliquer(screen.getByRole('button', { name: 'Haute' }));
    await ouvrir('Description');
    setInput(screen.getByLabelText('Début'), '');
    await ouvrir('Description');
    await envoyer(); // début vide : la ligne se rouvre sur lui
    expect(document.activeElement).toBe(screen.getByLabelText('Début'));
    setInput(screen.getByLabelText('Début'), '2026-08-01');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ priority: 'high', startDate: '2026-08-01' });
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
    await ouvrir('Échéance');
    setInput(screen.getByLabelText('Date d’échéance'), '2026-01-01');
    await ouvrir('Échéance'); // refermée : l'envoi doit la rouvrir
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Choisis une date après le début (12 août 2026).');
  });

  it('un départ vide n’est pas zéro, et viser son départ n’a pas de sens', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Rembourser mon prêt');
    await ouvrir('Mesure');
    await cliquer(screen.getByRole('button', { name: 'En €' })); // proposé d'après le titre
    setInput(screen.getByLabelText('Tu vises'), '0');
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

  it('le titre propose l’unité, et le départ quand il est évident', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Lire davantage de livres');
    expect(ligne('Mesure')).toBe('Des étapes'); // proposé, pas imposé
    await ouvrir('Mesure');
    await cliquer(screen.getByRole('button', { name: 'En livres' }));
    expect(valeur('Tu pars de')).toBe('0');
    setInput(screen.getByLabelText('Tu vises'), '12');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0].tracking).toEqual({
      type: 'QUANTITATIVE', unit: 'livres', startValue: 0, targetValue: 12,
    });
  });

  it('« Autre » demande l’unité, et changer d’avis rend les chiffres de la phrase', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres');
    await ouvrir('Mesure');
    await cliquer(screen.getByRole('button', { name: 'Autre' }));
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText('Tu comptes quoi ?'));
    await cliquer(screen.getByRole('button', { name: 'km' }));
    expect(valeur('Tu vises')).toBe('');
    await cliquer(screen.getByRole('button', { name: 'En livres' }));
    expect(ligne('Mesure')).toBe('De 0 à 12 livres');
  });

  it('une habitude à lier doit être choisie', async () => {
    etat.habits = [habit()];
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Méditer tous les jours pendant 3 mois');
    expect(screen.getByText(/est un rythme/)).toBeTruthy();
    await ouvrir('Mesure');
    await cliquer(screen.getByRole('button', { name: 'Avec une habitude' }));
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Choisis l’habitude à suivre.');

    await cliquer(screen.getByRole('button', { name: 'Méditation' }));
    // Repliée sur le choix, qui garde le focus et se rouvre d'un geste.
    expect(document.activeElement?.textContent).toBe('MéditationChanger');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0].tracking).toEqual({ type: 'QUALITATIVE', habitId: 'h1' });
  });
});

describe('GoalForm — premières étapes', () => {
  it('partent avec l’objectif, sans les lignes vides', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Courir un semi-marathon');
    await ouvrir('Mesure');
    setInput(screen.getByLabelText('Étape 2'), ' Courir 10 km ');
    expect(ligne('Mesure')).toBe('1 étape');
    await envoyer();
    expect(onSubmit.mock.calls[0]![1]).toEqual(['Courir 10 km']);
  });

  it('Entrée passe à l’étape suivante, puis valide sur une ligne vide', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Courir un semi-marathon');
    await ouvrir('Mesure');
    const entree = () => act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'Enter' }));
    screen.getByLabelText('Étape 1').focus();
    for (const [i, nom] of ['5 km', '10 km', '15 km'].entries()) {
      expect(document.activeElement).toBe(screen.getByLabelText(`Étape ${i + 1}`));
      setInput(document.activeElement as HTMLElement, nom);
      await entree();
    }
    expect(onSubmit).not.toHaveBeenCalled();
    await entree();
    expect(onSubmit.mock.calls[0]![1]).toEqual(['5 km', '10 km', '15 km']);
  });

  it('ne partent pas si l’objectif se mesure autrement', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Courir');
    await ouvrir('Mesure');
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
    expect(ligne('Mesure')).toBe('De 80 à 72,5 kg');
    await ouvrir('Mesure');
    expect([valeur('Tu pars de'), valeur('Tu vises')]).toEqual(['80', '72,5']);
    expect(screen.getByRole('button', { name: 'En kg' }).getAttribute('aria-pressed')).toBe('true');
    setInput(screen.getByLabelText('Titre'), 'Lire 12 livres en mai');
    await cliquer(screen.getByRole('button', { name: 'Enregistrer' }));
    const { id: _id, status: _status, createdAt: _createdAt, ...champs } = goal;
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
      { ...champs, title: 'Lire 12 livres en mai', tracking },
      [],
    );
  });

  it('« Abandonner » agit aussitôt : le message qui suit permet d’annuler', async () => {
    etat.habits = [];
    const onAbandon = vi.fn();
    render(<GoalForm goal={goal} onSubmit={vi.fn()} onAbandon={onAbandon} onCancel={vi.fn()} />);

    expect(screen.getByDisplayValue('Semi-marathon')).toBeTruthy();

    await act(async () => {
      screen.getByText('Abandonner l’objectif').click();
    });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onAbandon).toHaveBeenCalledTimes(1);
  });
});

describe('GoalForm — quitter sans enregistrer', () => {
  async function demande() {
    act(() => leave(() => {}));
    const demandee = screen.queryByRole('alertdialog') !== null;
    if (demandee) await cliquer(screen.getByRole('button', { name: 'Rester' }));
    return demandee;
  }

  it('demande seulement si quelque chose a changé', async () => {
    render(<><GoalForm onSubmit={vi.fn()} onCancel={vi.fn()} /><LeaveDialog /></>);
    expect(await demande()).toBe(false);
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres');
    expect(await demande()).toBe(true);
    setInput(screen.getByLabelText(PHRASE), '');
    expect(await demande()).toBe(false);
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

describe('GoalForm — avancer avec une habitude', () => {
  const lecture = habit({ id: 'h2', name: 'Lecture', tracking: { type: 'QUANTITY', unit: 'page', target: 20, inputMode: 'manual' } });

  it('proposé seulement si une habitude compte la même chose, et facultatif', async () => {
    etat.habits = [habit(), lecture];
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Lire 3000 pages');
    await ouvrir('Mesure');
    expect(screen.getByText('Avancer avec une habitude')).toBeTruthy();
    await cliquer(screen.getByRole('button', { name: /^Avancer avec une habitude/ }));
    await cliquer(screen.getByRole('button', { name: /Lecture/ }));
    expect(screen.getByText(/s’ajoutera ici, à partir du 12 août/)).toBeTruthy();
    await envoyer();
    expect(onSubmit.mock.calls[0]![0].tracking).toEqual({
      type: 'QUANTITATIVE', unit: 'pages', startValue: 0, targetValue: 3000, habitId: 'h2', habitUnit: 'page',
    });
  });

  it('sans habitude comparable, la question ne se pose pas', async () => {
    etat.habits = [habit()];
    creer();
    setInput(screen.getByLabelText(PHRASE), 'Lire 3000 pages');
    await ouvrir('Mesure');
    expect(screen.queryByText('Avancer avec une habitude')).toBeNull();
  });
});
