// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react';
import { act } from 'react';
import type { Goal, Habit, HabitLog, Measurement } from '../../db/types.ts';
import { MAX_QUANTITY_VALUE } from '../../lib/validation.ts';

/**
 * Fiche d'objectif — le bloc « Habitude liée » d'un objectif QUALITATIVE, qui
 * affiche la série de l'habitude. Les hooks Dexie sont remplacés ; le calcul de
 * série est le vrai code.
 *
 * `AUJOURD_HUI` est fixé et l'horloge système figée LOIN de cette date (cf.
 * `beforeEach`) : un calcul de série qui retomberait sur `new Date()` au lieu de
 * la date de `useToday` verrait des mois de jours manqués et afficherait « 0 j ».
 * Sans cet écart imposé, la régression ne casserait le test que certains jours de
 * l'année.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({
  habits: [] as unknown[],
  logs: [] as unknown[],
  measurements: [] as unknown[],
}));

vi.mock('../../hooks/useHabits.ts', () => ({ useAllHabits: () => etat.habits }));
vi.mock('../../hooks/useHabitLogs.ts', () => ({ useLogsOfHabit: () => etat.logs }));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));
const ecrire = vi.hoisted(() => ({
  addMeasurement: vi.fn(async () => {}),
  updateMeasurement: vi.fn(async () => {}),
  deleteMeasurement: vi.fn(async (id: string) => ({ id })),
  restoreMeasurement: vi.fn(async () => {}),
  setGoalStatus: vi.fn(async () => {}),
  addReview: vi.fn(async () => {}),
}));
vi.mock('../../hooks/useGoals.ts', () => ({ useGoal: () => undefined, setGoalStatus: ecrire.setGoalStatus }));
vi.mock('../../hooks/useMilestones.ts', () => ({
  useMilestonesForGoal: () => [],
  addMilestone: vi.fn(),
  toggleMilestone: vi.fn(),
  reorderMilestone: vi.fn(),
  deleteMilestone: vi.fn(),
  restoreMilestone: vi.fn(),
}));
vi.mock('../../hooks/useMeasurements.ts', () => ({
  useMeasurementsForGoal: () => etat.measurements,
  addMeasurement: ecrire.addMeasurement,
  updateMeasurement: ecrire.updateMeasurement,
  deleteMeasurement: ecrire.deleteMeasurement,
  restoreMeasurement: ecrire.restoreMeasurement,
}));
vi.mock('../../hooks/useGoalReviews.ts', () => ({ useReviewsForGoal: () => [], addReview: ecrire.addReview }));

import { GoalDetailScreen } from './GoalDetailScreen.tsx';
import { NoticeBar } from '../ui/NoticeBar.tsx';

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

const log = (date: string): HabitLog => ({
  id: `h1-${date}`,
  habitId: 'h1',
  date,
  createdAt: `${date}T08:00:00.000Z`,
});

const goal: Goal = {
  id: 'g1',
  title: 'Méditer tous les jours',
  description: '',
  category: 'Santé',
  startDate: '2026-01-01',
  targetDate: '2026-12-31',
  priority: 'medium',
  tracking: { type: 'QUALITATIVE', habitId: 'h1' },
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const goalQuantitative: Goal = {
  ...goal,
  id: 'g2',
  title: 'Perdre du poids',
  tracking: { type: 'QUANTITATIVE', unit: 'kg', startValue: 80, targetValue: 70 },
};

function afficher(logs: HabitLog[]) {
  etat.habits = [habit()];
  etat.logs = logs;
  return render(<GoalDetailScreen goal={goal} onBack={vi.fn()} onEdit={vi.fn()} />);
}

function setInput(el: HTMLElement, value: string) {
  const input = el as HTMLInputElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  // Seul `Date` est simulé : les timers réels restent nécessaires à React et à
  // Testing Library.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
  for (const f of Object.values(ecrire)) f.mockClear();
  etat.measurements = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('GoalDetailScreen — habitude liée', () => {
  it('affiche la série mesurée à la date affichée, pas à l’horloge système', () => {
    afficher([log('2026-08-10'), log('2026-08-11'), log('2026-08-12')]);

    expect(screen.getByText('Série actuelle : 3 jours')).toBeTruthy();
  });

  it('dit ce qui a été tenu quand la série est réellement cassée à cette date', () => {
    // Contre-épreuve : le test précédent doit valoir parce que la série existe,
    // pas parce que l'écran afficherait n'importe quoi.
    afficher([log('2026-08-01')]);

    expect(screen.getByText('1 jour sur les 14 derniers prévus')).toBeTruthy();
    expect(screen.queryByText(/Série actuelle/)).toBeNull();
  });
});

describe('GoalDetailScreen — relevé QUANTITATIVE (objectif « Perdre du poids »)', () => {
  const saisir = async () => cliquer('Noter une valeur');
  function afficherQuantitatif() {
    etat.habits = [];
    etat.logs = [];
    return render(<GoalDetailScreen goal={goalQuantitative} onBack={vi.fn()} onEdit={vi.fn()} />);
  }

  it('borne la magnitude du relevé, mais autorise une valeur négative (dette, perte…)', async () => {
    afficherQuantitatif();
    await saisir();
    const champ = screen.getByLabelText(/^Valeur/);

    setInput(champ, String(MAX_QUANTITY_VALUE + 1));
    expect(screen.queryByRole('alert')).toBeNull(); // rien tant qu'on n'a pas validé
    await cliquer('Enregistrer');
    expect(screen.getByRole('alert').textContent).toMatch(/^Indique un nombre entre/);
    expect(ecrire.addMeasurement).not.toHaveBeenCalled();

    setInput(champ, '-5'); // légitime : ex. variation négative d'un poids
    expect(screen.queryByRole('alert')).toBeNull();

    await cliquer('Enregistrer');
    await cliquer('Garder -5 kg'); // improbable pour 80 → 70 kg : demandé, jamais interdit
    expect(ecrire.addMeasurement).toHaveBeenCalledWith('g2', expect.any(Date), -5, undefined);
  });

  it('0 ou 10 kg vers 70 kg : rien ne s’enregistre sans confirmation, et l’on peut corriger', async () => {
    afficherQuantitatif();
    await saisir();
    const champ = () => screen.getByLabelText(/^Valeur/) as HTMLInputElement;
    for (const faute of ['0', '10']) {
      setInput(champ(), faute);
      await cliquer('Enregistrer');
      expect(screen.getByRole('alertdialog').textContent).toContain(`${faute} kg, c’est bien ça ?`);
      await cliquer('Corriger');
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(champ().value).toBe(faute);
    }
    expect(ecrire.addMeasurement).not.toHaveBeenCalled();
    setInput(champ(), '78');
    await cliquer('Enregistrer');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(ecrire.addMeasurement).toHaveBeenCalledExactlyOnceWith('g2', expect.any(Date), 78, undefined);
  });

  it('accepte une valeur dans les bornes et l’envoie', async () => {
    afficherQuantitatif();
    await saisir();
    setInput(screen.getByLabelText(/^Valeur/), '78.5');

    await cliquer('Enregistrer');
    expect(ecrire.addMeasurement).toHaveBeenCalledWith('g2', expect.any(Date), 78.5, undefined);
  });
});

const cliquer = (nom: string | RegExp) =>
  act(async () => screen.getByRole('button', { name: nom }).click());

describe('GoalDetailScreen — relevés à corriger', () => {
  const releve = (id: string, date: string, value: number, note?: string): Measurement => ({
    id, goalId: 'g2', date, createdAt: `${date}T08:00:00.000Z`, value, ...(note ? { note } : {}),
  });
  function afficherReleves(...measurements: Measurement[]) {
    etat.measurements = measurements;
    return render(<><GoalDetailScreen goal={goalQuantitative} onBack={vi.fn()} onEdit={vi.fn()} /><NoticeBar /></>);
  }

  it('un champ vide n’enregistre pas zéro ; un zéro écrit, si', async () => {
    afficherReleves();
    await cliquer('Noter une valeur');
    const champ = screen.getByLabelText(/^Valeur/);
    setInput(champ, '   ');
    await cliquer('Enregistrer');
    expect(ecrire.addMeasurement).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Écris la valeur relevée.');
    expect(document.activeElement).toBe(champ);
    setInput(champ, '0');
    await cliquer('Enregistrer');
    await cliquer('Garder 0 kg');
    expect(ecrire.addMeasurement).toHaveBeenCalledWith('g2', expect.any(Date), 0, undefined);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Valeur notée.')).toBeTruthy();
  });

  it('se corrigent : valeur, jour et note', async () => {
    afficherReleves(releve('m1', '2026-08-01', 80), releve('m2', '2026-08-10', 0, 'oups'));
    await cliquer('Corriger : 0 kg, 10 août 2026');
    const valeur = within(screen.getByRole('dialog')).getByLabelText(/^Valeur/);
    setInput(valeur, '');
    setInput(screen.getByLabelText('Jour'), '2026-08-13'); // demain
    await cliquer('Enregistrer');
    // Les deux messages d'un coup, chacun sous son champ, et le focus sur le premier.
    expect(screen.getAllByRole('alert').map((a) => a.id)).toEqual(['releve-valeur-erreur', 'releve-jour-erreur']);
    expect(document.activeElement).toBe(valeur);
    expect(ecrire.updateMeasurement).not.toHaveBeenCalled();
    setInput(valeur, '78,5');
    setInput(screen.getByLabelText('Jour'), '2026-08-11');
    await cliquer('Enregistrer');
    expect(ecrire.updateMeasurement).toHaveBeenCalledWith('m2', { date: '2026-08-11', value: 78.5, note: 'oups' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('une correction improbable se confirme aussi', async () => {
    afficherReleves(releve('m1', '2026-08-01', 78));
    await cliquer('Corriger : 78 kg, 1 août 2026');
    setInput(within(screen.getByRole('dialog')).getByLabelText(/^Valeur/), '7,8');
    await cliquer('Enregistrer');
    expect(ecrire.updateMeasurement).not.toHaveBeenCalled();
    await cliquer('Garder 7,8 kg');
    expect(ecrire.updateMeasurement).toHaveBeenCalledWith('m1', { date: '2026-08-01', value: 7.8, note: '' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('une confirmation n’efface pas le seul retour possible sur une suppression', async () => {
    afficherReleves(releve('m1', '2026-08-01', 80));
    await cliquer('Corriger : 80 kg, 1 août 2026');
    await cliquer('Supprimer la valeur');
    await cliquer('Noter une valeur');
    setInput(screen.getByLabelText(/^Valeur/), '79');
    await cliquer('Enregistrer');
    await cliquer('Annuler');
    expect(ecrire.restoreMeasurement).toHaveBeenCalledWith({ id: 'm1' });
  });

  it('se suppriment, et « Annuler » les remet', async () => {
    afficherReleves(releve('m1', '2026-08-01', 80));
    await cliquer('Corriger : 80 kg, 1 août 2026');
    await cliquer('Supprimer la valeur');
    expect(ecrire.deleteMeasurement).toHaveBeenCalledWith('m1');
    await cliquer('Annuler');
    expect(ecrire.restoreMeasurement).toHaveBeenCalledWith({ id: 'm1' });
  });

  it('les plus récents d’abord, cinq d’emblée, le reste à un geste', async () => {
    afficherReleves(...[1, 2, 3, 4, 5, 6, 7].map((j) => releve(`m${j}`, `2026-08-0${j}`, 80 - j)));
    const jours = () => screen.getAllByRole('button', { name: /^Corriger/ }).map((b) => b.getAttribute('aria-label'));
    expect(jours()).toHaveLength(5);
    expect(jours()[0]).toBe('Corriger : 73 kg, 7 août 2026');
    await cliquer('Voir les 7 valeurs');
    expect(jours()).toHaveLength(7);
  });
});

describe('GoalDetailScreen — terminer, abandonner, rouvrir', () => {
  const afficherObjectif = (over: Partial<Goal> = {}) =>
    render(<><GoalDetailScreen goal={{ ...goalQuantitative, ...over }} onBack={vi.fn()} onEdit={vi.fn()} /><NoticeBar /></>);

  it.each([['Marquer terminé', 'completed', 'Objectif terminé : Perdre du poids'], ['Arrêter l’objectif', 'abandoned', 'Objectif abandonné : Perdre du poids']])(
    '« %s » s’annule depuis le message', async (bouton, statut, message) => {
      afficherObjectif();
      await cliquer('Options de l’objectif');
      await cliquer('Clôturer');
      await cliquer(bouton);
      expect(ecrire.setGoalStatus).toHaveBeenLastCalledWith('g2', statut);
      expect(screen.getByText(message)).toBeTruthy();
      await cliquer('Annuler');
      expect(ecrire.setGoalStatus).toHaveBeenLastCalledWith('g2', 'active');
    });

  it('un objectif terminé se rouvre, et ne compte plus de jours', async () => {
    // Échéance passée : « 20 jours restants » s'affichait alors.
    afficherObjectif({ status: 'completed', targetDate: '2026-07-23' });
    expect(screen.queryByText(/restant|retard/)).toBeNull();
    expect(screen.getByText('Du 1er janvier 2026 au 23 juillet 2026')).toBeTruthy();
    await cliquer('Rouvrir l’objectif');
    expect(ecrire.setGoalStatus).toHaveBeenLastCalledWith('g2', 'active');
  });
});

describe('GoalDetailScreen — objectif clôturé', () => {
  it('son résultat ne bouge plus : il faut d’abord le rouvrir', async () => {
    etat.measurements = [{ id: 'm', goalId: 'g2', date: '2026-08-10', createdAt: '2026-08-10T08:00:00.000Z', value: 75 }];
    render(<GoalDetailScreen goal={{ ...goalQuantitative, status: 'completed', targetDate: '2026-07-23', closedOn: '2026-08-11' }} onBack={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Noter une valeur' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Corriger/ })).toBeNull();
    await cliquer('Options de l’objectif');
    expect(screen.queryByRole('button', { name: 'Modifier' })).toBeNull();
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    await cliquer('Faire le point');
    expect(screen.queryByText(/-\d+ jour|−\d+ jour/)).toBeNull();
    expect(screen.queryByLabelText('Changer l’échéance')).toBeNull();
  });
});

describe('GoalDetailScreen — faire le point', () => {
  const ouvrirPoint = async (over: Partial<Goal> = {}) => {
    render(<GoalDetailScreen goal={{ ...goalQuantitative, ...over }} onBack={vi.fn()} onEdit={vi.fn()} />);
    await cliquer('Faire le point');
  };
  const ecrirePoint = () => fireEvent.change(screen.getByLabelText('Où en es-tu ?'), { target: { value: 'Ça avance' } });

  it('vide, il dit ce qui manque', async () => {
    await ouvrirPoint();
    await cliquer('Enregistrer');
    expect(screen.getByRole('alert').id).toBe('point-note-erreur');
    expect(ecrire.addReview).not.toHaveBeenCalled();
  });

  it('refuse de reporter l’échéance à une date passée', async () => {
    await ouvrirPoint({ targetDate: '2026-08-01' }); // en retard : la laisser telle quelle ne reporte rien
    ecrirePoint();
    await act(async () => screen.getByLabelText('Changer l’échéance').click());
    await cliquer('Enregistrer');
    expect(screen.getByRole('alert').textContent).toBe('Choisis une date à partir du 12 août 2026.');
    setInput(screen.getByLabelText('Nouvelle échéance'), '2026-08-12');
    await cliquer('Enregistrer');
    expect(ecrire.addReview).toHaveBeenCalledExactlyOnceWith('g2', 'Ça avance', '2026-08-12');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('GoalDetailScreen — objectif nourri par une habitude', () => {
  const lecture = habit({ name: 'Lecture', tracking: { type: 'QUANTITY', unit: 'pages', target: 20, inputMode: 'manual' } });
  const lire: Goal = {
    ...goal,
    tracking: { type: 'QUANTITATIVE', unit: 'pages', startValue: 0, targetValue: 100, habitId: 'h1' },
  };
  const montrer = (h: Habit) => {
    etat.habits = [h];
    etat.logs = [{ ...log('2026-08-10'), value: 30 }, { ...log('2026-08-11'), value: 20 }];
    const onOpenHabit = vi.fn();
    render(<GoalDetailScreen goal={lire} onBack={vi.fn()} onEdit={vi.fn()} onOpenHabit={onOpenHabit} />);
    return onOpenHabit;
  };

  it('additionne ses quantités, et l’ouvre d’un geste', () => {
    const onOpenHabit = montrer(lecture);
    expect(screen.getByText('50')).toBeTruthy();
    expect(screen.getByText('sur 100 pages')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Lecture/ }));
    expect(onOpenHabit).toHaveBeenCalledWith(lecture, etat.logs);
  });

  it('dit pourquoi rien ne s’ajoute quand l’unité a changé', () => {
    montrer(habit({ name: 'Lecture', tracking: { type: 'QUANTITY', unit: 'min', target: 20, inputMode: 'manual' } }));
    expect(screen.getByText('0')).toBeTruthy();
    expect(screen.getByText(/ne se compte plus en/)).toBeTruthy();
  });
});

describe('GoalDetailScreen — cible atteinte', () => {
  const atteint = (value: number): Measurement => ({ id: 'm', goalId: 'g2', date: '2026-08-10', createdAt: '2026-08-10T08:00:00.000Z', value });
  const ouvrir = () => render(<GoalDetailScreen goal={goalQuantitative} onBack={vi.fn()} onEdit={vi.fn()} />);
  const fete = () => document.querySelector('.atteint') !== null;

  it('se fête une seule fois, et de nouveau si la cible est reperdue puis reprise', () => {
    localStorage.clear();
    etat.habits = [];
    etat.measurements = [atteint(70)];
    ouvrir();
    expect(fete()).toBe(true);
    expect(screen.getByRole('button', { name: 'Clôturer l’objectif' })).toBeTruthy();
    cleanup();
    ouvrir();
    expect(fete()).toBe(false);
    cleanup();
    etat.measurements = [atteint(75)];
    ouvrir();
    expect(fete()).toBe(false);
    cleanup();
    etat.measurements = [atteint(69)];
    ouvrir();
    expect(fete()).toBe(true);
  });
});
