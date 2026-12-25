// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { Habit, HabitLog } from '../../db/types.ts';

/**
 * Écran Détail — les trois compteurs (série actuelle, meilleure série,
 * complétions). Les hooks Dexie sont remplacés ; le calcul de série est le vrai
 * code, check-in optimiste compris.
 *
 * `AUJOURD_HUI` est fixé et l'horloge système figée LOIN de cette date (cf.
 * `beforeEach`) : un calcul de série qui retomberait sur `new Date()` au lieu de
 * la date de `useToday` verrait des mois de jours manqués et afficherait une série
 * cassée. Sans cet écart imposé, la régression ne casserait le test que certains
 * jours de l'année.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({ logs: [] as unknown[] }));

vi.mock('../../hooks/useHabitLogs.ts', () => ({
  useLogsOfHabit: () => etat.logs,
  toggleCheckin: vi.fn(async () => {}),
  addQuantityValue: vi.fn(),
  setNote: vi.fn(),
  toggleChecklistItem: vi.fn(),
}));
vi.mock('../../hooks/useHabits.ts', () => ({
  startTimer: vi.fn(),
  pauseTimer: vi.fn(),
  resumeTimer: vi.fn(),
  stopTimer: vi.fn(),
  cancelTimer: vi.fn(),
}));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { HabitDetail } from './HabitDetail.tsx';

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

function afficher(logs: HabitLog[], h: Habit = habit()) {
  etat.logs = logs;
  return render(<HabitDetail habit={h} onBack={vi.fn()} onEdit={vi.fn()} />);
}

/** Valeur d'un compteur, lue via son libellé (les trois se ressemblent). */
function compteur(label: string): string {
  const el = screen.getByText(label).previousElementSibling;
  return el?.textContent ?? '';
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

describe('HabitDetail — compteurs de série', () => {
  it('compte la série jusqu’à la date affichée, pas jusqu’à l’horloge système', () => {
    afficher([log('2026-08-10'), log('2026-08-11'), log('2026-08-12')]);

    expect(compteur('Série actuelle')).toBe('3');
    expect(compteur('Meilleure série')).toBe('3');
    expect(compteur('Complétions')).toBe('3');
  });

  it('n’exige pas le check-in du jour affiché (grâce du jour de référence)', () => {
    // La série court jusqu'au 11 : la journée du 12 n'étant pas terminée, elle ne
    // casse rien. Un scan qui irait jusqu'en 2027 verrait, lui, une série morte.
    afficher([log('2026-08-10'), log('2026-08-11')]);

    expect(compteur('Série actuelle')).toBe('2');
  });
});

describe('HabitDetail — accès à la saisie du jour', () => {
  const checklist = habit({
    tracking: {
      type: 'CHECKLIST',
      items: [
        { id: 'i1', label: 'Échauffement' },
        { id: 'i2', label: 'Cardio' },
      ],
    },
  });

  it('une habitude à ÉTAPES propose la carte « Aujourd’hui »', () => {
    // Sans elle, cocher ses étapes depuis cette fiche imposait un détour par un
    // tap sur la heatmap — la carte n'existait que pour les habitudes chiffrées.
    afficher([], checklist);

    expect(screen.getByRole('button', { name: /^Aujourd’hui/ })).toBeTruthy();
    expect(screen.getByText('0 / 2 étapes')).toBeTruthy();
  });

  it('une habitude BOOLEAN n’en a pas (rien à saisir)', () => {
    afficher([]);
    expect(screen.queryByRole('button', { name: /^Aujourd’hui/ })).toBeNull();
  });
});
