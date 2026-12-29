// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Goal, Habit, HabitLog, Milestone } from '../../db/types.ts';

/**
 * Écran Objectifs — la progression et les jours restants (`lib/goals`, déjà
 * testé en pur) doivent être branchés sur la bonne habitude/les bons jalons, et
 * la date de référence de `useToday` doit se propager jusqu'à `goalProgress` /
 * `daysRemaining`. Contient aussi `ChallengeSection` en enfant réel : ses
 * propres hooks sont mockés pour rester silencieux (elle a ses tests dédiés).
 *
 * Horloge système figée LOIN d'`AUJOURD_HUI` (cf. `beforeEach`) : un calcul qui
 * retomberait sur l'horloge système afficherait des jours restants et un
 * pourcentage différents de ceux calculés à la main ci-dessous.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({
  goals: [] as unknown[],
  completedOrAbandoned: [] as unknown[],
  milestones: [] as unknown[],
  measurements: [] as unknown[],
  habits: [] as unknown[],
  logs: [] as unknown[],
  challenges: [] as unknown[],
}));

vi.mock('../../hooks/useGoals.ts', () => ({
  useActiveGoals: () => etat.goals,
  useCompletedOrAbandonedGoals: () => etat.completedOrAbandoned,
}));
vi.mock('../../hooks/useMilestones.ts', () => ({ useAllMilestones: () => etat.milestones }));
vi.mock('../../hooks/useMeasurements.ts', () => ({ useAllMeasurements: () => etat.measurements }));
vi.mock('../../hooks/useHabits.ts', () => ({
  useActiveHabits: () => etat.habits,
  useAllHabits: () => etat.habits,
}));
vi.mock('../../hooks/useHabitLogs.ts', async (importOriginal) => {
  const reel = await importOriginal<typeof import('../../hooks/useHabitLogs.ts')>();
  return { ...reel, useAllLogs: () => etat.logs };
});
vi.mock('../../hooks/useChallenges.ts', () => ({
  useAllChallenges: () => etat.challenges,
  createChallenge: vi.fn(),
  deleteChallenge: vi.fn(),
}));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { GoalsScreen } from './GoalsScreen.tsx';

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

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1',
  title: 'Objectif',
  description: '',
  category: '',
  startDate: '2026-01-01',
  targetDate: '2026-12-31',
  priority: 'medium',
  tracking: { type: 'MILESTONES' },
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

function reset() {
  etat.goals = [];
  etat.completedOrAbandoned = [];
  etat.milestones = [];
  etat.measurements = [];
  etat.habits = [];
  etat.logs = [];
  etat.challenges = [];
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
  reset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('GoalsScreen — chargement et vide', () => {
  it('affiche un état de chargement tant que goals/jalons/mesures ne sont pas résolus', () => {
    etat.goals = undefined as unknown as unknown[];
    render(<GoalsScreen onOpenGoal={vi.fn()} onCreate={vi.fn()} />);
    expect(screen.getByText('Chargement…')).toBeTruthy();
  });

  it.each(['milestones', 'measurements', 'habits', 'logs', 'challenges', 'completedOrAbandoned'] as const)(
    'attend %s pour tout montrer d’un coup, sans saut',
    (cle) => {
      etat[cle] = undefined as unknown as unknown[];
      render(<GoalsScreen onOpenGoal={vi.fn()} onCreate={vi.fn()} />);
      expect(screen.queryByText('Défis mensuels')).toBeNull();
      expect(screen.queryByText(/Aucun objectif/)).toBeNull();
    },
  );

  it('sans objectif, affiche le message vide et pas de grille', () => {
    render(<GoalsScreen onOpenGoal={vi.fn()} onCreate={vi.fn()} />);
    expect(screen.getByText('Aucun objectif en cours')).toBeTruthy();
  });

  it('« Créer un objectif » appelle onCreate', async () => {
    const onCreate = vi.fn();
    render(<GoalsScreen onOpenGoal={vi.fn()} onCreate={onCreate} />);
    await act(async () => {
      screen.getByText('Créer un objectif').click();
    });
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});

describe('GoalsScreen — progression MILESTONES et jours restants', () => {
  it('compte les jalons et signale une échéance passée à la date affichée', async () => {
    const g = goal({ id: 'g1', title: 'Semi-marathon', targetDate: '2026-08-10' }); // avant AUJOURD_HUI
    etat.goals = [g];
    const ms: Milestone[] = [
      { id: 'm1', goalId: 'g1', title: 'Étape 1', done: true, order: 0 },
      { id: 'm2', goalId: 'g1', title: 'Étape 2', done: false, order: 1 },
    ];
    etat.milestones = ms;

    const onOpenGoal = vi.fn();
    render(<GoalsScreen onOpenGoal={onOpenGoal} onCreate={vi.fn()} />);

    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('étape sur 2')).toBeTruthy();
    expect(screen.getByText('Échéance passée, le 10 août 2026')).toBeTruthy();

    await act(async () => {
      screen.getByText('Semi-marathon').closest('button')!.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    expect(onOpenGoal).toHaveBeenCalledWith(g);
  });
});

describe('GoalsScreen — objectif QUALITATIVE lié à une habitude', () => {
  it('calcule le taux de complétion depuis les vrais logs de l’habitude liée', () => {
    const g = goal({
      id: 'g2',
      title: 'Méditer souvent',
      startDate: '2026-08-01',
      targetDate: '2026-08-31', // après AUJOURD_HUI -> borné à aujourd'hui
      tracking: { type: 'QUALITATIVE', habitId: 'h1' },
    });
    etat.goals = [g];
    etat.habits = [habit()];
    // Fenêtre close : 01 -> 11 août = 11 jours attendus (DAILY), 6 complétés.
    etat.logs = [
      log('2026-08-01'),
      log('2026-08-02'),
      log('2026-08-03'),
      log('2026-08-04'),
      log('2026-08-05'),
      log('2026-08-06'),
    ];

    render(<GoalsScreen onOpenGoal={vi.fn()} onCreate={vi.fn()} />);

    expect(screen.getByText('55 %')).toBeTruthy(); // 6/11
    expect(screen.getByText('6/11 jours prévus')).toBeTruthy();
    expect(screen.getByText('Jusqu’au 31 août 2026')).toBeTruthy();
  });
});

describe('GoalsScreen — rangement', () => {
  it('sépare ce qui est prêt à clôturer, en cours et programmé', () => {
    etat.goals = [
      goal({ id: 'a', title: 'Atteint' }),
      goal({ id: 'b', title: 'En route' }),
      goal({ id: 'c', title: 'Plus tard', startDate: '2026-09-01' }),
    ];
    etat.milestones = [
      { id: 'm1', goalId: 'a', title: 'x', done: true, order: 0 },
      { id: 'm2', goalId: 'b', title: 'x', done: false, order: 0 },
    ];
    render(<GoalsScreen onOpenGoal={vi.fn()} onCreate={vi.fn()} />);
    const sous = (titre: string) => screen.getByRole('heading', { name: titre }).closest('section')!.textContent;
    expect(sous('Prêts à clôturer')).toContain('Atteint');
    expect(sous('En cours')).toContain('En route');
    expect(sous('Programmés')).toContain('Commence le 1er septembre 2026');
  });
});

describe('GoalsScreen — clôturés', () => {
  it('repliés par défaut, dépliés au clic, ouvrent au clic sur une ligne', async () => {
    const done = goal({ id: 'g3', title: 'Objectif clos', status: 'completed' });
    etat.completedOrAbandoned = [done];
    const onOpenGoal = vi.fn();

    render(<GoalsScreen onOpenGoal={onOpenGoal} onCreate={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Clôturés 1' })).toBeTruthy();
    expect(screen.queryByText('Objectif clos')).toBeNull();

    await act(async () => {
      screen.getByRole('button', { name: 'Clôturés 1' }).click();
    });
    expect(screen.getByText('Objectif clos')).toBeTruthy();

    await act(async () => {
      screen.getByText('Objectif clos').closest('button')!.dispatchEvent(
        new MouseEvent('click', { bubbles: true }),
      );
    });
    expect(onOpenGoal).toHaveBeenCalledWith(done);
  });
});
