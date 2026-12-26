// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import type { Habit, HabitLog } from '../../db/types.ts';

/**
 * Section privée — la pastille de série de chaque habitude. Les hooks chiffrés
 * sont remplacés (leur propre chiffrement a ses tests) ; le calcul de série est le
 * vrai code.
 *
 * `AUJOURD_HUI` est fixé et l'horloge système figée LOIN de cette date (cf.
 * `beforeEach`) : un calcul de série qui retomberait sur `new Date()` au lieu de
 * la date de `useToday` verrait des mois de jours manqués et afficherait « Aucune
 * série ». Sans cet écart imposé, la régression ne casserait le test que certains
 * jours de l'année.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({
  habits: [] as unknown[],
  logs: [] as unknown[],
}));

vi.mock('../../hooks/usePrivateHabits.ts', () => ({
  usePrivateHabits: () => etat.habits,
  usePrivateArchivedHabits: () => [],
  createPrivateHabit: vi.fn(),
  updatePrivateHabit: vi.fn(),
  archivePrivateHabit: vi.fn(),
  unarchivePrivateHabit: vi.fn(),
  startPrivateTimer: vi.fn(),
  cancelPrivateTimer: vi.fn(),
}));
vi.mock('../../hooks/usePrivateHabitLogs.ts', () => ({
  usePrivateLogs: () => etat.logs,
  togglePrivateCheckin: vi.fn(async () => {}),
  addPrivateQuantityValue: vi.fn(),
  setPrivateNote: vi.fn(),
  stopPrivateTimer: vi.fn(),
}));
vi.mock('../../hooks/usePrivateBackup.ts', () => ({
  exportPrivateBackup: vi.fn(),
  getLastPrivateBackupAt: () => null,
}));
vi.mock('../../hooks/useVault.tsx', () => ({ useVault: () => ({ lock: vi.fn(), key: {} }) }));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));
// Le journal a ses propres dépendances (entrées chiffrées) et n'est pas le sujet.
vi.mock('./PrivateJournalView.tsx', () => ({ PrivateJournalView: () => null }));

import { PrivateScreen } from './PrivateScreen.tsx';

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
  return render(<PrivateScreen onBack={vi.fn()} />);
}

/** Ligne d'une habitude, repérée par son nom. */
function ligne(nom: string): HTMLElement {
  return screen.getByText(nom).closest('div[role="button"]') as HTMLElement;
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

describe('PrivateScreen — série affichée', () => {
  it('compte la série jusqu’à la date affichée, pas jusqu’à l’horloge système', () => {
    afficher([habit()], [log('h1', '2026-08-10'), log('h1', '2026-08-11'), log('h1', '2026-08-12')]);

    expect(within(ligne('Méditation')).getByText('3 jours d’affilée')).toBeTruthy();
  });

  it('ne mélange pas les séries de deux habitudes', () => {
    afficher(
      [habit(), habit({ id: 'h2', name: 'Lecture' })],
      [log('h1', '2026-08-12'), log('h2', '2026-08-11'), log('h2', '2026-08-12')],
    );

    expect(within(ligne('Méditation')).getByText('1 jour d’affilée')).toBeTruthy();
    expect(within(ligne('Lecture')).getByText('2 jours d’affilée')).toBeTruthy();
  });
});
