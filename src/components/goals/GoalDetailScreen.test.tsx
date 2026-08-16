// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Goal, Habit, HabitLog } from '../../db/types.ts';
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
}));

vi.mock('../../hooks/useHabits.ts', () => ({ useActiveHabits: () => etat.habits }));
vi.mock('../../hooks/useHabitLogs.ts', () => ({ useLogsOfHabit: () => etat.logs }));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));
vi.mock('../../hooks/useGoals.ts', () => ({ useGoal: () => undefined, setGoalStatus: vi.fn() }));
vi.mock('../../hooks/useMilestones.ts', () => ({
  useMilestonesForGoal: () => [],
  addMilestone: vi.fn(),
  toggleMilestone: vi.fn(),
  reorderMilestone: vi.fn(),
  deleteMilestone: vi.fn(),
}));
const ecrire = vi.hoisted(() => ({ addMeasurement: vi.fn(async () => {}) }));
vi.mock('../../hooks/useMeasurements.ts', () => ({
  useMeasurementsForGoal: () => [],
  addMeasurement: ecrire.addMeasurement,
}));
vi.mock('../../hooks/useGoalReviews.ts', () => ({ useReviewsForGoal: () => [] }));

import { GoalDetailScreen } from './GoalDetailScreen.tsx';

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
  ecrire.addMeasurement.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('GoalDetailScreen — habitude liée', () => {
  it('affiche la série mesurée à la date affichée, pas à l’horloge système', () => {
    afficher([log('2026-08-10'), log('2026-08-11'), log('2026-08-12')]);

    expect(screen.getByText('Série actuelle : 3 j')).toBeTruthy();
  });

  it('affiche 0 j quand la série est réellement cassée à cette date', () => {
    // Contre-épreuve : le test précédent doit valoir parce que la série existe,
    // pas parce que l'écran afficherait n'importe quoi.
    afficher([log('2026-08-01')]);

    expect(screen.getByText('Série actuelle : 0 j')).toBeTruthy();
  });
});

describe('GoalDetailScreen — relevé QUANTITATIVE (objectif « Perdre du poids »)', () => {
  function afficherQuantitatif() {
    etat.habits = [];
    etat.logs = [];
    return render(<GoalDetailScreen goal={goalQuantitative} onBack={vi.fn()} onEdit={vi.fn()} />);
  }

  it('borne la magnitude du relevé, mais autorise une valeur négative (dette, perte…)', async () => {
    afficherQuantitatif();
    const champ = screen.getByPlaceholderText('Valeur (kg)');

    setInput(champ, String(MAX_QUANTITY_VALUE + 1));
    expect(screen.getByText('Ajouter')).toHaveProperty('disabled', true);
    expect(screen.getByText(/Valeur entre/)).toBeTruthy();

    setInput(champ, '-5'); // légitime : ex. variation négative d'un poids
    expect(screen.getByText('Ajouter')).toHaveProperty('disabled', false);

    await act(async () => {
      screen.getByText('Ajouter').click();
    });
    expect(ecrire.addMeasurement).toHaveBeenCalledWith('g2', expect.any(Date), -5, undefined);
  });

  it('accepte une valeur dans les bornes et l’envoie', async () => {
    afficherQuantitatif();
    setInput(screen.getByPlaceholderText('Valeur (kg)'), '78.5');

    await act(async () => {
      screen.getByText('Ajouter').click();
    });
    expect(ecrire.addMeasurement).toHaveBeenCalledWith('g2', expect.any(Date), 78.5, undefined);
  });
});
