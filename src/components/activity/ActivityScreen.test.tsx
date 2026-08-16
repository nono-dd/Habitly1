// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import { subDays } from 'date-fns';
import type { Habit, HabitLog, EarnedBadge } from '../../db/types.ts';
import { dayKey } from '../../lib/frequency.ts';

/**
 * Fil d'activité — fusion check-ins/badges (`buildActivityFeed`, déjà testée en
 * pur dans lib/activity.test.ts), filtrage et pagination. Les hooks Dexie sont
 * remplacés ; la construction du fil est le vrai code.
 *
 * Horloge système figée LOIN d'`AUJOURD_HUI` (cf. `beforeEach`) : `dayLabel`
 * (« Aujourd'hui »/« Hier ») compare au jour de `useToday`, jamais à l'horloge
 * système directement — un calcul qui retomberait sur `new Date()` verrait des
 * mois d'écart et n'afficherait plus aucun de ces deux libellés.
 */
const AUJOURD_HUI = new Date(2026, 7, 12, 10); // mercredi 12 août 2026, 10h
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({
  habits: [] as unknown[],
  logs: [] as unknown[],
  badges: [] as unknown[],
}));

vi.mock('../../hooks/useHabits.ts', () => ({ useAllHabits: () => etat.habits }));
vi.mock('../../hooks/useHabitLogs.ts', () => ({ useAllLogs: () => etat.logs }));
vi.mock('../../hooks/useBadges.ts', () => ({ useEarnedBadges: () => etat.badges }));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { ActivityScreen } from './ActivityScreen.tsx';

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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('ActivityScreen — regroupement par jour', () => {
  it('regroupe sous « Aujourd’hui » / « Hier », un événement chacun', () => {
    etat.habits = [habit()];
    etat.logs = [log('2026-08-12'), log('2026-08-11')];
    etat.badges = [];

    render(<ActivityScreen />);

    expect(screen.getByText('Aujourd’hui')).toBeTruthy();
    expect(screen.getByText('Hier')).toBeTruthy();
    expect(screen.getAllByText('Méditation complétée')).toHaveLength(2);
  });
});

describe('ActivityScreen — filtre', () => {
  it('« Badges » n’affiche que les badges débloqués', async () => {
    etat.habits = [habit()];
    etat.logs = [log('2026-08-12')];
    const badge: EarnedBadge = { id: 'b1', habitId: 'h1', badgeType: 'streak_3', earnedAt: '2026-08-12T09:00:00.000Z' };
    etat.badges = [badge];

    render(<ActivityScreen />);
    expect(screen.getByText('Méditation complétée')).toBeTruthy();

    await act(async () => {
      screen.getByText('Badges').click();
    });

    expect(screen.queryByText('Méditation complétée')).toBeNull();
    expect(screen.getByText(/Badge débloqué/)).toBeTruthy();
  });

  it('sans aucun badge, le message dédié s’affiche', async () => {
    etat.habits = [habit()];
    etat.logs = [log('2026-08-12')];
    etat.badges = [];

    render(<ActivityScreen />);
    await act(async () => {
      screen.getByText('Badges').click();
    });

    expect(screen.getByText('Aucun badge débloqué pour l’instant.')).toBeTruthy();
  });
});

describe('ActivityScreen — pagination', () => {
  it('« Charger plus » révèle les événements au-delà de la première page', async () => {
    etat.habits = [habit()];
    // 65 jours consécutifs > PAGE_SIZE (60).
    etat.logs = Array.from({ length: 65 }, (_, i) => log(dayKey(subDays(AUJOURD_HUI, i))));
    etat.badges = [];

    render(<ActivityScreen />);

    expect(screen.getAllByText('Méditation complétée')).toHaveLength(60);
    expect(screen.getByText('Charger plus')).toBeTruthy();

    await act(async () => {
      screen.getByText('Charger plus').click();
    });

    expect(screen.getAllByText('Méditation complétée')).toHaveLength(65);
    expect(screen.getByText('C’est le début de ton fil.')).toBeTruthy();
  });
});
