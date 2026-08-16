// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';

/**
 * Défis mensuels — la progression réelle (`challengeProgress`, déjà testée en
 * pur dans lib/challenges.test.ts) doit être correctement branchée sur les logs
 * de l'habitude choisie, et la création doit valider mois/habitude/jours visés
 * avant d'écrire.
 *
 * Horloge système figée LOIN d'`AUJOURD_HUI` (cf. `beforeEach`) : `ChallengeForm`
 * initialise son mois par défaut depuis `useToday()`, jamais l'horloge système
 * directement — un calcul qui y retomberait afficherait un mois différent de
 * celui attendu ci-dessous.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({ challenges: [] as unknown[] }));
const ecrire = vi.hoisted(() => ({
  createChallenge: vi.fn(async () => 'c1'),
  deleteChallenge: vi.fn(async () => {}),
}));

vi.mock('../../hooks/useChallenges.ts', () => ({
  useAllChallenges: () => etat.challenges,
  createChallenge: ecrire.createChallenge,
  deleteChallenge: ecrire.deleteChallenge,
}));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { ChallengeSection } from './ChallengeSection.tsx';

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

vi.mock('../../hooks/useHabits.ts', () => ({
  useActiveHabits: () => [habit()],
  useAllHabits: () => [habit()],
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
  ecrire.createChallenge.mockClear();
  ecrire.deleteChallenge.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ChallengeSection — progression affichée', () => {
  it('compte les jours complets du mois pour l’habitude du défi', () => {
    etat.challenges = [
      { id: 'c1', habitId: 'h1', month: '2026-08', targetDays: 20, createdAt: '2026-08-01T00:00:00.000Z' },
    ];
    const logsByHabit = new Map([['h1', [log('2026-08-01'), log('2026-08-02'), log('2026-08-03')]]]);

    render(<ChallengeSection logsByHabit={logsByHabit} />);

    expect(screen.getByText('3 / 20 jours')).toBeTruthy();
    expect(screen.getByText('En cours')).toBeTruthy();
  });
});

describe('ChallengeSection — création', () => {
  it('bloque le lancement sans habitude choisie, valide une fois complété', async () => {
    etat.challenges = [];
    render(<ChallengeSection logsByHabit={new Map()} />);

    await act(async () => {
      screen.getByText('Nouveau défi').click();
    });

    const lancer = screen.getByText('Lancer le défi');
    expect(lancer).toHaveProperty('disabled', true);

    const select = document.getElementById('challenge-habit') as HTMLSelectElement;
    await act(async () => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')!.set!;
      nativeSetter.call(select, 'h1');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(lancer).toHaveProperty('disabled', false);
    await act(async () => {
      lancer.click();
    });

    expect(ecrire.createChallenge).toHaveBeenCalledWith({ habitId: 'h1', month: '2026-08', targetDays: 20 });
  });
});

describe('ChallengeSection — suppression', () => {
  it('supprime seulement après confirmation', async () => {
    etat.challenges = [
      { id: 'c1', habitId: 'h1', month: '2026-08', targetDays: 20, createdAt: '2026-08-01T00:00:00.000Z' },
    ];
    render(<ChallengeSection logsByHabit={new Map()} />);

    await act(async () => {
      screen.getByLabelText('Supprimer le défi').click();
    });
    expect(ecrire.deleteChallenge).not.toHaveBeenCalled();

    await act(async () => {
      screen.getByText('Supprimer').click();
    });
    expect(ecrire.deleteChallenge).toHaveBeenCalledWith('c1');
  });
});
