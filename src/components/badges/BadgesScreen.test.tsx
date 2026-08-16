// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { Habit, HabitLog } from '../../db/types.ts';

/**
 * Écran Réussites — la progression vers les badges verrouillés, qui repose sur la
 * MEILLEURE série en cours parmi les habitudes. Les hooks Dexie sont remplacés,
 * le calcul de série est le vrai code.
 *
 * `AUJOURD_HUI` est fixé et l'horloge système figée LOIN de cette date (cf.
 * `beforeEach`) : un calcul de série qui retomberait sur `new Date()` au lieu de
 * la date de `useToday` verrait des mois de jours manqués, la série tomberait à
 * zéro et la progression disparaîtrait. Sans cet écart imposé, la régression ne
 * casserait le test que certains jours de l'année.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({
  habits: [] as unknown[],
  logs: [] as unknown[],
}));

vi.mock('../../hooks/useHabits.ts', () => ({ useActiveHabits: () => etat.habits }));
vi.mock('../../hooks/useHabitLogs.ts', () => ({ useAllLogs: () => etat.logs }));
vi.mock('../../hooks/useBadges.ts', () => ({ useEarnedBadges: () => [] }));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { BadgesScreen } from './BadgesScreen.tsx';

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

const log = (habitId: string, date: string): HabitLog => ({
  id: `${habitId}-${date}`,
  habitId,
  date,
  createdAt: `${date}T08:00:00.000Z`,
});

function afficher(habits: Habit[], logs: HabitLog[]) {
  etat.habits = habits;
  etat.logs = logs;
  return render(<BadgesScreen />);
}

beforeEach(() => {
  // Seul `Date` est simulé : les timers réels restent nécessaires à React et à
  // Testing Library.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('BadgesScreen — progression vers les badges verrouillés', () => {
  it('mesure la série sur la date affichée, pas sur l’horloge système', () => {
    afficher([habit()], [log('h1', '2026-08-10'), log('h1', '2026-08-11'), log('h1', '2026-08-12')]);

    // 3 jours de suite au 12 août → progression vers le badge « 7 jours ».
    expect(screen.getByText('3/7')).toBeTruthy();
  });

  it('garde le cumul de complétions cohérent avec la série', () => {
    afficher([habit()], [log('h1', '2026-08-11'), log('h1', '2026-08-12')]);

    expect(screen.getByText('2/3')).toBeTruthy(); // série vers « 3 jours »
    expect(screen.getByText('2/10')).toBeTruthy(); // cumul vers « 10 complétions »
  });
});
