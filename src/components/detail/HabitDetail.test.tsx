// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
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
const ecrire = vi.hoisted(() => ({
  toggleCheckin: vi.fn(async (_habitId: string, _date: Date) => {}),
  pauseHabit: vi.fn(async (_id: string, _days: number | null) => {}),
  resumeHabit: vi.fn(async (_id: string) => {}),
  setDay: vi.fn(async (_id: string, _date: Date, _choice: string) => {}),
}));

vi.mock('../../hooks/useHabitLogs.ts', () => ({
  useLogsOfHabit: () => etat.logs,
  toggleCheckin: ecrire.toggleCheckin,
  addQuantityValue: vi.fn(),
  setNote: vi.fn(),
  toggleChecklistItem: vi.fn(),
}));
vi.mock('../../hooks/useHabits.ts', () => ({
  useHabit: () => undefined, // pas encore relue : la fiche montre l'habitude reçue
  pauseHabit: ecrire.pauseHabit,
  resumeHabit: ecrire.resumeHabit,
  setDay: ecrire.setDay,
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
  vi.clearAllMocks();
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

  it('au lendemain d’un oubli, dit ce qui a été tenu au lieu d’un zéro', () => {
    afficher([log('2026-08-07'), log('2026-08-08'), log('2026-08-09'), log('2026-08-10')]);

    expect(screen.queryByText('Série actuelle')).toBeNull();
    // Du 29 juillet au 11 août : quatorze jours prévus, quatre tenus.
    expect(compteur('Derniers jours prévus')).toBe('4sur 14');
    expect(compteur('Meilleure série')).toBe('4');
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

  it('une habitude BOOLEAN se coche d’ici, sans attendre la base', () => {
    ecrire.toggleCheckin.mockClear();
    afficher([]);
    const carte = screen.getByRole('button', { name: /^Aujourd’hui/ });
    expect(carte.textContent).toBe('Aujourd’huiPas encore faitCocher');
    fireEvent.click(carte);
    expect(ecrire.toggleCheckin).toHaveBeenCalledWith('h1', AUJOURD_HUI);
    expect(carte.textContent).toBe('Aujourd’huiFaitDécocher');
  });

  it('un jour qui ne porte qu’une note n’est pas fait', () => {
    afficher([{ ...log('2026-08-12'), value: 0, target: 1, note: 'Malade' }]);
    expect(screen.getByRole('button', { name: /^Aujourd’hui.*Cocher$/ })).toBeTruthy();
    expect(screen.getByText('Malade')).toBeTruthy();
  });
});

describe('HabitDetail — jours passés et pause', () => {
  const jour = (nom: RegExp) => screen.getByRole('gridcell', { name: nom });
  const bouton = (nom: RegExp) => screen.getByRole('button', { name: nom });

  it('dit de chaque jour s’il est fait, manqué, passé ou sans rien de prévu', () => {
    afficher(
      [log('2026-08-03'), log('2026-08-12')], // lundi et mercredi
      habit({
        frequency: { type: 'SPECIFIC_DAYS', days: [1, 3] },
        pauses: [{ from: '2026-08-10', until: '2026-08-11' }],
      }),
    );
    jour(/^lundi 3 août 2026 : Fait$/);
    jour(/^mercredi 5 août 2026 : Manqué$/);
    jour(/^lundi 10 août 2026 : Passé$/);
    jour(/^mardi 11 août 2026 : Rien de prévu$/);
  });

  it('un jour d’avant demande lequel il était, sans rien écrire avant le choix', () => {
    afficher([log('2026-08-12')]);
    fireEvent.click(jour(/^mardi 11 août 2026/));
    expect(ecrire.toggleCheckin).not.toHaveBeenCalled();

    const feuille = within(screen.getByRole('dialog'));
    expect(feuille.getByText(/La série a repris depuis/)).toBeTruthy();
    expect(feuille.getByRole('button', { name: 'Pas fait' })).toHaveProperty('ariaPressed', 'true');
    fireEvent.click(feuille.getByRole('button', { name: 'Passer ce jour' }));
    expect(ecrire.setDay).toHaveBeenCalledWith('h1', new Date(2026, 7, 11), 'skipped');
  });

  it('aujourd’hui se coche toujours d’un seul geste', () => {
    afficher([]);
    fireEvent.click(jour(/^mercredi 12 août 2026/));
    expect(ecrire.toggleCheckin).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('met en pause pour la durée choisie', () => {
    afficher([]);
    fireEvent.click(bouton(/^Mettre en pause$/));
    fireEvent.click(bouton(/^Une semaine/));
    expect(ecrire.pauseHabit).toHaveBeenCalledWith('h1', 7);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('en pause, annonce la reprise et permet de l’avancer', () => {
    afficher([], habit({ pauses: [{ from: '2026-08-10', until: '2026-08-21' }] }));
    expect(screen.getByText(/Reprise le vendredi 21 août/)).toBeTruthy();
    fireEvent.click(bouton(/^Reprendre$/));
    expect(ecrire.resumeHabit).toHaveBeenCalledWith('h1');
  });
});

describe('HabitDetail — grille des jours', () => {
  const grille = () => screen.getByRole('grid');
  const actif = () => document.getElementById(grille().getAttribute('aria-activedescendant')!)!.title;

  it('se parcourt aux flèches, s’arrête à aujourd’hui, et Entrée ouvre le jour', () => {
    afficher([]);
    expect(actif()).toMatch(/^mercredi 12 août 2026/);
    fireEvent.keyDown(grille(), { key: 'ArrowDown' }); // demain : refusé
    fireEvent.keyDown(grille(), { key: 'ArrowRight' });
    expect(actif()).toMatch(/^mercredi 12 août 2026/);
    fireEvent.keyDown(grille(), { key: 'ArrowLeft' });
    fireEvent.keyDown(grille(), { key: 'ArrowUp' });
    expect(actif()).toMatch(/^mardi 4 août 2026/);
    fireEvent.keyDown(grille(), { key: 'Enter' });
    expect(within(screen.getByRole('dialog')).getByText(/4 août/)).toBeTruthy();
  });

  it('montre six mois, puis l’année sur demande', () => {
    afficher([]);
    expect(screen.queryByTitle(/ 5 janvier 2026/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 12 derniers mois' }));
    expect(screen.getByTitle(/ 5 janvier 2026/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: '12 derniers mois' })).toBeTruthy();
  });

  it('tant que l’historique n’est pas lu, ne montre pas une série à zéro', () => {
    etat.logs = undefined as unknown as unknown[];
    render(<HabitDetail habit={habit()} onBack={vi.fn()} onEdit={vi.fn()} />);
    expect(screen.queryByRole('grid')).toBeNull();
    expect(screen.getByText('Série actuelle').closest('.invisible')).toBeTruthy();
  });
});
