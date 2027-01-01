// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { act } from 'react';
import type { Challenge, Habit, HabitLog } from '../../db/types.ts';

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

const etat = vi.hoisted(() => ({ challenges: [] as unknown[], today: undefined as Date | undefined, habits: undefined as unknown[] | undefined }));
const ecrire = vi.hoisted(() => ({
  createChallenge: vi.fn(async () => 'c1'),
  deleteChallenge: vi.fn(async () => {}),
  createHabit: vi.fn(async (_draft: unknown) => 'h-neuve'),
}));

vi.mock('../../hooks/useChallenges.ts', () => ({
  createChallenge: ecrire.createChallenge,
  deleteChallenge: ecrire.deleteChallenge,
}));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => etat.today ?? AUJOURD_HUI }));

import { useState } from 'react';
import { ChallengeForm, ChallengeSection as Section } from './ChallengeSection.tsx';
import { LeaveDialog } from '../ui/LeaveDialog.tsx';
import { NoticeBar } from '../ui/NoticeBar.tsx';

/** `GoalsScreen` fournit les défis, les habitudes et le bouton : ici, ceux du test. */
function ChallengeSection({ logsByHabit }: { logsByHabit: Map<string, HabitLog[]> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Créer un défi</button>
      <Section challenges={etat.challenges as Challenge[]} habits={[habit()]} logsByHabit={logsByHabit} />
      {open && <ChallengeForm challenges={etat.challenges as Challenge[]} logsByHabit={logsByHabit} onClose={() => setOpen(false)} />}
    </>
  );
}

const cliquer = (nom: string) => act(async () => screen.getByRole('button', { name: nom }).click());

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
  useActiveHabits: () => etat.habits ?? [habit()],
  createHabit: ecrire.createHabit,
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
  ecrire.createChallenge.mockClear();
  ecrire.deleteChallenge.mockClear();
  ecrire.createHabit.mockClear();
});
afterEach(() => {
  cleanup();
  etat.today = undefined;
  etat.habits = undefined;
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

describe('ChallengeSection — cible hors de portée et réussite', () => {
  const defi = (targetDays: number, month = '2026-08') => ({ id: `c${targetDays}${month}`, habitId: 'h1', month, targetDays, createdAt: '2026-08-01T00:00:00.000Z' });
  const jours = (n: number) => new Map([['h1', Array.from({ length: n }, (_, i) => log(`2026-08-0${i + 1}`))]]);
  const fete = () => document.querySelector('.atteint') !== null;
  beforeEach(() => localStorage.clear());

  it('prévient quand il ne reste plus assez de jours, et seulement alors', () => {
    etat.challenges = [defi(25)];
    render(<ChallengeSection logsByHabit={jours(3)} />); // 3 + du 12 au 31 = 23
    expect(screen.getByText(/^Au mieux 23 jours/)).toBeTruthy();
    cleanup();
    etat.challenges = [defi(23)];
    render(<ChallengeSection logsByHabit={jours(3)} />);
    expect(screen.queryByText(/^Au mieux/)).toBeNull();
  });

  it('se fête une fois, pas pour un vieux défi', () => {
    etat.challenges = [defi(3)];
    render(<ChallengeSection logsByHabit={jours(3)} />);
    expect(screen.getByText('Réussi')).toBeTruthy();
    expect(fete()).toBe(true);
    cleanup();
    render(<ChallengeSection logsByHabit={jours(3)} />);
    expect(fete()).toBe(false);
    cleanup();
    etat.challenges = [defi(1, '2026-07')];
    render(<ChallengeSection logsByHabit={new Map([['h1', [log('2026-07-02')]]])} />);
    expect(screen.getByText('Réussi')).toBeTruthy();
    expect(fete()).toBe(false);
  });
});

describe('ChallengeSection — création', () => {
  it('refuse un second défi en cours sur la même habitude et le même mois', async () => {
    etat.challenges = [{ id: 'c1', habitId: 'h1', month: '2026-08', targetDays: 20, createdAt: '2026-08-01T00:00:00.000Z' }];
    render(<ChallengeSection logsByHabit={new Map()} />);
    await cliquer('Créer un défi');
    await cliquer('Méditation');
    await cliquer('Lancer le défi');
    expect(screen.getByRole('alert').textContent).toMatch(/déjà un défi/);
    expect(ecrire.createChallenge).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Mois'), { target: { value: '2026-09' } });
    await cliquer('Lancer le défi');
    expect(ecrire.createChallenge).toHaveBeenCalledTimes(1);
  });

  it('sans habitude choisie, dit ce qui manque et y mène ; complété, lance et le confirme', async () => {
    etat.challenges = [];
    render(<><ChallengeSection logsByHabit={new Map()} /><NoticeBar /></>);
    await cliquer('Créer un défi');

    await cliquer('Lancer le défi');
    expect(ecrire.createChallenge).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Choisis l’habitude à tenir.');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Méditation' }));

    await cliquer('Méditation');
    expect(screen.queryByRole('alert')).toBeNull(); // corrigé : le message s'en va seul
    await cliquer('Lancer le défi');
    expect(ecrire.createChallenge).toHaveBeenCalledExactlyOnceWith({ habitId: 'h1', month: '2026-08', targetDays: 20 });
    expect(screen.getByText('Défi lancé : Méditation, 20 jours.')).toBeTruthy();
  });

  it.each([
    ['un mois passé', '2026-07', '10', /^Ce mois est passé/],
    ['31 jours dans un mois de 30', '2026-09', '31', /^30 jours au maximum/],
    ['zéro jour', '2026-09', '0', /^Indique un nombre de jours/],
    ['un nombre à virgule', '2026-09', '2,5', /^Indique un nombre de jours/],
    ['un mois tapé de travers', 'août', '10', 'Choisis un mois.'],
  ])('refuse %s', async (_nom, mois, jours, message) => {
    etat.challenges = [];
    render(<ChallengeSection logsByHabit={new Map()} />);
    await cliquer('Créer un défi');
    await cliquer('Méditation');
    fireEvent.change(screen.getByLabelText('Mois'), { target: { value: mois } });
    fireEvent.change(screen.getByLabelText('Jours visés'), { target: { value: jours } });
    await cliquer('Lancer le défi');
    expect(screen.getByRole('alert').textContent).toMatch(message);
    expect(ecrire.createChallenge).not.toHaveBeenCalled();
  });
});

it('un défi perdu d’avance : le maximum est dit avant, et la cible refusée', async () => {
  etat.challenges = [];
  // Le 12 août, 2 jours déjà faits : restent 20 jours, du 12 au 31.
  render(<ChallengeSection logsByHabit={new Map([['h1', [log('2026-08-01'), log('2026-08-02')]]])} />);
  await cliquer('Créer un défi');
  await cliquer('Méditation');
  expect(screen.getByRole('status').textContent).toBe('Déjà 2 jours ce mois-là. Tu peux en viser 22 au maximum.');
  const jours = screen.getByLabelText('Jours visés') as HTMLInputElement;
  fireEvent.change(jours, { target: { value: '25' } });
  await cliquer('Lancer le défi');
  expect(screen.getByRole('alert').textContent).toContain('22 jours au maximum');
  expect(ecrire.createChallenge).not.toHaveBeenCalled();
  fireEvent.change(jours, { target: { value: '2' } });
  expect(screen.getByRole('alert').textContent).toBe('Tu en as déjà fait 2 ce mois-là : vise plus.');
  fireEvent.change(jours, { target: { value: '25' } });
  // « Diminuer » ramène tout de suite dans le possible, et ne laisse plus remonter.
  await cliquer('Diminuer');
  expect(jours.value).toBe('22');
  expect(screen.getByRole('button', { name: 'Augmenter' })).toHaveProperty('disabled', true);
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

it('un défi commencé ne se ferme pas sans demander ; vierge, si', async () => {
  etat.challenges = [];
  render(<><ChallengeSection logsByHabit={new Map()} /><LeaveDialog /></>);
  await cliquer('Créer un défi');
  await cliquer('Annuler');
  expect(screen.queryByRole('dialog')).toBeNull();

  await cliquer('Créer un défi');
  const jours = screen.getByLabelText('Jours visés') as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(jours, '12');
    jours.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await cliquer('Annuler');
  expect(screen.getByRole('alertdialog')).toBeTruthy();
  await cliquer('Quitter');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('le nombre proposé reste possible en fin de mois, et ne reproche rien avant l’habitude', async () => {
  etat.today = new Date('2026-08-26T10:00:00');
  etat.challenges = [];
  render(<ChallengeSection logsByHabit={new Map()} />);
  await cliquer('Créer un défi');
  await cliquer('Lancer le défi');
  expect(screen.getByRole('alert').textContent).toBe('Choisis l’habitude à tenir.');
  await cliquer('Méditation');
  expect(screen.getByLabelText('Jours visés')).toHaveProperty('value', '6'); // du 26 au 31
  await cliquer('Lancer le défi');
  expect(ecrire.createChallenge).toHaveBeenCalledExactlyOnceWith({ habitId: 'h1', month: '2026-08', targetDays: 6 });
});

describe('créer l’habitude depuis le défi', () => {
  const nommer = (texte: string) => fireEvent.change(screen.getByLabelText('Nouvelle habitude'), { target: { value: texte } });

  it('crée l’habitude puis le défi, sans quitter la feuille', async () => {
    etat.challenges = [];
    render(<><ChallengeSection logsByHabit={new Map()} /><NoticeBar /></>);
    await cliquer('Créer un défi');
    await cliquer('Créer une nouvelle habitude');
    await cliquer('Lancer le défi');
    expect(screen.getByRole('alert').textContent).toMatch(/^Décris l’habitude/);

    nommer('Lire 20 pages');
    await cliquer('Lancer le défi');
    expect(ecrire.createHabit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: 'Lire', tracking: { type: 'QUANTITY', unit: 'pages', target: 20, inputMode: 'manual' } }),
    );
    expect(ecrire.createChallenge).toHaveBeenCalledExactlyOnceWith({ habitId: 'h-neuve', month: '2026-08', targetDays: 20 });
    expect(screen.getByText('« Lire » est ajoutée. Défi lancé : Lire, 20 jours.')).toBeTruthy();
  });

  it('défi refusé par l’appareil : réessayer ne crée pas l’habitude deux fois', async () => {
    etat.challenges = [];
    etat.habits = [];
    ecrire.createChallenge.mockRejectedValueOnce(new Error('quota'));
    const refus = vi.fn((e: Event) => e.preventDefault());
    const nodeRefus = () => {};
    const node = (globalThis as unknown as { process: Record<'on' | 'off', (event: string, run: () => void) => void> }).process;
    window.addEventListener('unhandledrejection', refus);
    node.on('unhandledRejection', nodeRefus);
    render(<ChallengeSection logsByHabit={new Map()} />);
    await cliquer('Créer un défi');
    nommer('Marcher');
    await cliquer('Lancer le défi');
    await cliquer('Lancer le défi');
    await new Promise((r) => setTimeout(r, 0));
    window.removeEventListener('unhandledrejection', refus);
    node.off('unhandledRejection', nodeRefus);
    expect(ecrire.createChallenge).toHaveBeenCalledTimes(2);
    expect(ecrire.createHabit).toHaveBeenCalledTimes(1);
  });
});
