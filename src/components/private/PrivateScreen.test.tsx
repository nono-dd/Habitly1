// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { act } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';

/**
 * Section privée — la série de chaque habitude et les gestes de base. Les hooks chiffrés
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

const ecrire = vi.hoisted(() => ({ cocher: vi.fn(async () => {}), pause: vi.fn(async () => {}), lock: vi.fn() }));

vi.mock('../../hooks/usePrivateHabits.ts', () => ({
  usePrivateHabits: () => etat.habits,
  usePrivateArchivedHabits: () => [],
  createPrivateHabit: vi.fn(),
  updatePrivateHabit: vi.fn(),
  pausePrivateHabit: ecrire.pause,
  resumePrivateHabit: vi.fn(async () => {}),
  archivePrivateHabit: vi.fn(),
  unarchivePrivateHabit: vi.fn(),
  startPrivateTimer: vi.fn(),
  cancelPrivateTimer: vi.fn(),
}));
vi.mock('../../hooks/usePrivateHabitLogs.ts', () => ({
  usePrivateLogs: () => etat.logs,
  togglePrivateCheckin: ecrire.cocher,
  setPrivateQuantityValue: vi.fn(async () => {}),
  addPrivateQuantityValue: vi.fn(),
  setPrivateNote: vi.fn(),
  stopPrivateTimer: vi.fn(),
}));
vi.mock('../../hooks/usePrivateBackup.ts', () => ({
  exportPrivateBackup: vi.fn(),
  getLastPrivateBackupAt: () => null,
}));
vi.mock('../../hooks/useVault.tsx', () => ({ useVault: () => ({ lock: ecrire.lock, key: 'cle' }) }));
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

/** Série lue dans le calendrier d'une habitude : Gérer, sa fiche, son calendrier. */
function serie(nom: string): string {
  fireEvent.click(screen.getByRole('button', { name: 'Gérer' }));
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${nom}`) }));
  fireEvent.click(screen.getByRole('button', { name: 'Voir le calendrier' }));
  const valeur = screen.getByText('Série actuelle').previousElementSibling!.textContent!;
  for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Retour' }));
  return valeur;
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

    expect(serie('Méditation')).toBe('3');
  });

  it('ne mélange pas les séries de deux habitudes', () => {
    afficher(
      [habit(), habit({ id: 'h2', name: 'Lecture' })],
      [log('h1', '2026-08-12'), log('h2', '2026-08-11'), log('h2', '2026-08-12')],
    );

    expect(serie('Méditation')).toBe('1');
    expect(serie('Lecture')).toBe('2');
  });
});

describe('PrivateScreen — gestes', () => {
  const cliquer = (nom: string | RegExp) => act(async () => screen.getByRole('button', { name: nom }).click());

  it('se coche depuis la carte du jour, d’un seul geste', async () => {
    afficher([habit()], []);
    await cliquer('Cocher · Méditation');
    expect(ecrire.cocher).toHaveBeenCalledWith('cle', 'h1', AUJOURD_HUI);
  });

  it('se met en pause depuis ses options', async () => {
    afficher([habit()], []);
    await cliquer('Gérer');
    await cliquer(/^Méditation/);
    await cliquer('Options de l’habitude');
    await cliquer('Mettre en pause');
    await cliquer(/^Une semaine/);
    expect(ecrire.pause).toHaveBeenCalledWith('cle', 'h1', 7);
  });

  it('« Verrouiller et quitter » oublie la clé avant de sortir', async () => {
    const onBack = vi.fn();
    etat.habits = [];
    render(<PrivateScreen onBack={onBack} />);
    expect(screen.getByText('Ton espace est prêt')).toBeTruthy();
    await cliquer('Verrouiller et quitter');
    expect(ecrire.lock).toHaveBeenCalled();
    expect(onBack).toHaveBeenCalled();
  });
});
