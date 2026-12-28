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

const PHRASE = 'Nom de l’objectif';

function creer() {
  const onSubmit = vi.fn<(draft: GoalDraft, steps: string[]) => void>();
  render(<GoalForm onSubmit={onSubmit} onCancel={vi.fn()} />);
  return onSubmit;
}
const cliquer = (el: HTMLElement) => act(async () => el.click());
const bouton = (label: string) => screen.getByRole('button', { name: label });
/** « Continuer » à la première étape, « Enregistrer » à la seconde. */
const continuer = () => cliquer(bouton('Continuer'));
const envoyer = async () => {
  if (screen.queryByRole('button', { name: 'Continuer' })) await continuer();
  await cliquer(bouton('Enregistrer'));
};
const nommer = (phrase: string) => setInput(screen.getByLabelText(PHRASE), phrase);
const methode = (label: string) => cliquer(screen.getByLabelText(label));
const valeur = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

describe('GoalForm — création', () => {
  it('un nom suffit : trois mois, des étapes à venir', async () => {
    const onSubmit = creer();
    nommer('  apprendre le piano  ');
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

  it('la phrase règle la méthode, l’échéance et le chiffre', async () => {
    const onSubmit = creer();
    nommer('Lire 12 livres en 6 mois');
    expect((screen.getByLabelText('Atteindre une valeur') as HTMLInputElement).checked).toBe(true);
    await continuer();
    expect(screen.getByRole('heading', { name: 'Quelle est ta cible ?' })).toBeTruthy();
    expect([valeur('Valeur de départ'), valeur('Cible'), valeur('Échéance')]).toEqual(['0', '12', '2027-02-12']);
    await envoyer();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      title: 'Lire 12 livres',
      targetDate: '2027-02-12',
      tracking: { type: 'QUANTITATIVE', unit: 'livres', startValue: 0, targetValue: 12 },
    });
  });

  it('« Perdre 5 kg » demande le départ, puis calcule la cible', async () => {
    const onSubmit = creer();
    nommer('Perdre 5 kg');
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/^Indique d’où tu pars/);
    expect(document.activeElement).toBe(screen.getByLabelText('Valeur de départ'));
    expect(screen.getByLabelText('Cible').getAttribute('aria-invalid')).toBe('false');

    setInput(screen.getByLabelText('Valeur de départ'), '80,3');
    expect(valeur('Cible')).toBe('75,3');
    // La suite de la phrase n'efface pas ce qui vient d'être saisi.
    await cliquer(bouton('Retour'));
    nommer('Perdre 5 kg avant l’été');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      title: 'Perdre 5 kg',
      targetDate: '2027-06-20',
      tracking: { type: 'QUANTITATIVE', unit: 'kg', startValue: 80.3, targetValue: 75.3 },
    });
  });

  it('un mot rendu au nom n’est plus interprété', async () => {
    const onSubmit = creer();
    nommer('Lire 12 livres en mai');
    expect(screen.getByText('Échéance : 31 mai 2027')).toBeTruthy();
    await cliquer(bouton('Garder « en mai » dans le nom'));
    await envoyer();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ title: 'Lire 12 livres en mai', targetDate: '2026-11-12' });
  });

  it('un réglage à la main prime, jusqu’à ce qu’on en écrive un autre', async () => {
    creer();
    nommer('Lire 12 livres en mai');
    await continuer();
    await cliquer(bouton('1 an'));
    expect(valeur('Échéance')).toBe('2027-08-12');
    await cliquer(bouton('Retour'));
    expect(screen.queryByText(/^Garder « en mai »/)).toBeNull();
    nommer('Lire 12 livres en juin');
    await continuer();
    expect(valeur('Échéance')).toBe('2027-06-30');
  });

  it('priorité, description et début restent réglables', async () => {
    const onSubmit = creer();
    nommer('Apprendre le piano');
    await continuer();
    await cliquer(bouton('Priorité, description, catégorie'));
    await cliquer(bouton('Haute'));
    await cliquer(bouton('Autre date'));
    setInput(screen.getByLabelText('Date de début'), '');
    await envoyer();
    expect(document.activeElement).toBe(screen.getByLabelText('Date de début'));
    setInput(screen.getByLabelText('Date de début'), '2026-08-01');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ priority: 'high', startDate: '2026-08-01' });
  });

  it('un exemple remplit la phrase', async () => {
    creer();
    await cliquer(bouton('Courir un semi-marathon en mai'));
    expect(valeur(PHRASE)).toBe('Courir un semi-marathon en mai');
    expect(screen.queryByRole('group', { name: 'Exemples' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText(PHRASE));
  });
});

describe('GoalForm — ce qui manque', () => {
  it('sans nom, on reste à la première étape et le champ est désigné', async () => {
    const onSubmit = creer();
    await continuer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Donne un nom à ton objectif.');
    expect(screen.getByText('1 sur 2')).toBeTruthy();
  });

  it('une échéance avant le début est refusée', async () => {
    const onSubmit = creer();
    nommer('Apprendre le piano');
    await continuer();
    setInput(screen.getByLabelText('Échéance'), '2026-01-01');
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Choisis une date après le début (12 août 2026).');
  });

  it('un départ vide n’est pas zéro, et viser son départ n’a pas de sens', async () => {
    const onSubmit = creer();
    nommer('Rembourser mon prêt');
    await methode('Atteindre une valeur');
    await continuer();
    await cliquer(bouton('En €')); // proposé d'après le nom
    setInput(screen.getByLabelText('Cible'), '0');
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    setInput(screen.getByLabelText('Valeur de départ'), '0');
    expect(screen.getByRole('alert').textContent).toMatch(/^La cible est déjà ta valeur de départ/);
    setInput(screen.getByLabelText('Valeur de départ'), '-1 500');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0].tracking).toEqual({
      type: 'QUANTITATIVE', unit: '€', startValue: -1500, targetValue: 0,
    });
  });

  it('le nom propose l’unité, et le départ quand il est évident', async () => {
    const onSubmit = creer();
    nommer('Lire davantage de livres');
    expect((screen.getByLabelText('Accomplir des étapes') as HTMLInputElement).checked).toBe(true); // proposé, pas imposé
    await methode('Atteindre une valeur');
    await continuer();
    await cliquer(bouton('En livres'));
    expect(valeur('Valeur de départ')).toBe('0');
    setInput(screen.getByLabelText('Cible'), '12');
    await envoyer();
    expect(onSubmit.mock.calls[0]![0].tracking).toEqual({
      type: 'QUANTITATIVE', unit: 'livres', startValue: 0, targetValue: 12,
    });
  });

  it('« Autre » demande l’unité, et changer d’avis rend les chiffres de la phrase', async () => {
    const onSubmit = creer();
    nommer('Lire 12 livres');
    await continuer();
    await cliquer(bouton('Autre'));
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText('Ce que tu comptes'));
    await cliquer(bouton('km'));
    expect(valeur('Cible')).toBe('');
    await cliquer(bouton('En livres'));
    expect([valeur('Valeur de départ'), valeur('Cible')]).toEqual(['0', '12']);
  });

  it('une habitude à lier doit être choisie', async () => {
    etat.habits = [habit()];
    const onSubmit = creer();
    nommer('Méditer tous les jours pendant 3 mois');
    expect(screen.getByText(/est un rythme/)).toBeTruthy();
    await methode('Maintenir une régularité');
    await envoyer();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Choisis l’habitude à suivre.');

    await cliquer(bouton('Méditation'));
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
    await continuer();
    setInput(screen.getByLabelText('Étape 2'), ' Courir 10 km ');
    await envoyer();
    expect(onSubmit.mock.calls[0]![1]).toEqual(['Courir 10 km']);
  });

  it('Entrée passe à l’étape suivante, puis valide sur une ligne vide', async () => {
    const onSubmit = creer();
    setInput(screen.getByLabelText(PHRASE), 'Courir un semi-marathon');
    await continuer();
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
    await continuer();
    setInput(screen.getByLabelText('Étape 1'), 'Courir 10 km');
    await cliquer(bouton('Retour'));
    nommer('Courir 100 km');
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

  it('le nom n’est plus une phrase : renommer ne change ni la date ni le suivi', async () => {
    const onSubmit = vi.fn<(draft: GoalDraft, steps: string[]) => void>();
    const tracking = { type: 'QUANTITATIVE' as const, unit: 'kg', startValue: 80, targetValue: 72.5 };
    render(<GoalForm goal={{ ...goal, tracking }} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect([valeur('Valeur de départ'), valeur('Cible')]).toEqual(['80', '72,5']);
    expect(screen.getByRole('button', { name: 'En kg' }).getAttribute('aria-pressed')).toBe('true');
    setInput(screen.getByLabelText(PHRASE), 'Lire 12 livres en mai');
    await cliquer(screen.getByRole('button', { name: 'Enregistrer' }));
    const { id: _id, status: _status, createdAt: _createdAt, ...champs } = goal;
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
      { ...champs, title: 'Lire 12 livres en mai', tracking },
      [],
    );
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
    await continuer();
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
    await continuer();
    expect(screen.queryByText('Avancer avec une habitude')).toBeNull();
  });
});
