// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { act } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';

/**
 * Écran d'accueil — le chemin quotidien : cocher, corriger un oubli, lire sa
 * série. Les hooks Dexie sont remplacés (la persistance a ses propres tests) ;
 * tout le reste est le vrai code, y compris le check-in optimiste et le cache de
 * mémoïsation des séries — c'est justement leur enchaînement qu'on veut voir.
 *
 * `AUJOURD_HUI` est fixé : une série se compte jusqu'à aujourd'hui, un test qui
 * lirait l'horloge changerait de résultat au fil des jours.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026

/** Horloge système figée LOIN de `AUJOURD_HUI` (cf. `beforeEach`). Un calcul de
 *  série qui retomberait sur `new Date()` au lieu de la date de `useToday` verrait
 *  alors des mois de jours attendus manqués : la série tombe à zéro et le test
 *  échoue. Sans cet écart imposé, la régression ne casserait le test que les jours
 *  où l'horloge réelle s'éloigne assez du 12 août 2026. */
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({
  habits: [] as unknown[],
  logs: [] as unknown[],
}));
// Signatures respectées : c'est ce qui donne son type à `mock.calls`, donc ce
// qui fait échouer la compilation si un argument change de nature.
const ecrire = vi.hoisted(() => ({
  toggleCheckin: vi.fn(async (_habitId: string, _date: Date) => {}),
  reorderHabits: vi.fn(async (_ids: string[]) => {}),
}));

vi.mock('../../hooks/useHabits.ts', () => ({
  useActiveHabits: () => etat.habits,
  useArchivedHabits: () => [],
  unarchiveHabit: vi.fn(),
  deleteHabit: vi.fn(),
  reorderHabits: ecrire.reorderHabits,
  startTimer: vi.fn(),
  stopTimer: vi.fn(),
  cancelTimer: vi.fn(),
}));

vi.mock('../../hooks/useHabitLogs.ts', async (importOriginal) => {
  // `groupLogsByHabit` est une fonction pure du même module : on garde le vrai
  // code et on ne remplace que ce qui touche la base.
  const reel = await importOriginal<typeof import('../../hooks/useHabitLogs.ts')>();
  return {
    ...reel,
    useAllLogs: () => etat.logs,
    toggleCheckin: ecrire.toggleCheckin,
    addQuantityValue: vi.fn(),
    setNote: vi.fn(),
  };
});

vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));
vi.mock('../../hooks/useProfile.ts', () => ({ useProfile: () => [{ firstName: 'Test' }, vi.fn()] }));
vi.mock('../../hooks/useBadges.ts', () => ({ useEarnedBadges: () => [] }));
vi.mock('../../hooks/useBackup.ts', () => ({
  getLastBackupAt: () => AUJOURD_HUI.toISOString(),
  getFirstSeenAt: () => AUJOURD_HUI.toISOString(),
}));
vi.mock('../../hooks/useWeeklyRecap.ts', () => ({
  getDismissedRecapWeek: () => null,
  dismissRecapForWeek: vi.fn(),
}));

import { HomeScreen } from './HomeScreen.tsx';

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

const log = (habitId: string, date: string, value?: number): HabitLog => ({
  id: `${habitId}-${date}`,
  habitId,
  date,
  createdAt: `${date}T08:00:00.000Z`,
  ...(value !== undefined ? { value } : {}),
});

function afficher(habits: Habit[], logs: HabitLog[]) {
  etat.habits = habits;
  etat.logs = logs;
  return render(<HomeScreen onOpenHabit={vi.fn()} onOpenSettings={vi.fn()} onCreate={vi.fn()} />);
}

/** Passe en vue « Vue détaillée » (rangée des 7 jours + grille). */
async function vueDetaillee() {
  await act(async () => {
    screen.getByRole('button', { name: 'Vue détaillée' }).click();
  });
}

beforeEach(() => {
  // Seul `Date` est simulé : les timers réels restent nécessaires à React et à
  // Testing Library.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
  ecrire.toggleCheckin.mockClear();
  ecrire.reorderHabits.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('HomeScreen — check-in du jour', () => {
  it('valide aujourd’hui et bascule la pastille SANS attendre la base', async () => {
    // Le cœur du check-in optimiste : la base ne renverra jamais le nouveau log
    // dans ce test (`etat.logs` ne bouge pas), et pourtant la pastille doit
    // passer à « coché » — sinon le doigt attend la transaction.
    afficher([habit()], []);
    const valider = screen.getByRole('button', { name: 'Valider : Méditation' });
    expect(valider).toHaveProperty('ariaPressed', 'false');

    await act(async () => {
      valider.click();
    });

    expect(ecrire.toggleCheckin).toHaveBeenCalledTimes(1);
    const [habitId, date] = ecrire.toggleCheckin.mock.calls[0]!;
    expect(habitId).toBe('h1');
    expect(date).toEqual(AUJOURD_HUI);
    expect(valider).toHaveProperty('ariaPressed', 'true');
  });

  it('compte la journée dans la phrase d’accueil', async () => {
    afficher([habit(), habit({ id: 'h2', name: 'Lecture' })], []);
    expect(screen.getByText(/2 habitudes t’attendent/)).toBeTruthy();

    await act(async () => {
      screen.getByRole('button', { name: 'Valider : Lecture' }).click();
    });

    expect(screen.getByText(/Plus qu’une habitude/)).toBeTruthy();
  });

  it('n’écrit rien pour une habitude QUANTITY : elle ouvre la saisie', async () => {
    // Une quantité ne se déduit pas d'un tap (combien ? sur quel total ?) —
    // la bascule directe est réservée aux BOOLEAN.
    afficher([habit({ tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } })], []);

    await act(async () => {
      screen.getByRole('button', { name: 'Ajouter une valeur : Méditation' }).click();
    });

    expect(ecrire.toggleCheckin).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('HomeScreen — check-in rétroactif (rangée des 7 jours)', () => {
  it('vise le jour tapé, pas aujourd’hui', async () => {
    // Le piège : tous ces boutons se ressemblent, et une erreur d'index passerait
    // inaperçue à l'œil — le check-in atterrirait sur le mauvais jour.
    afficher([habit()], []);
    await vueDetaillee();

    await act(async () => {
      screen.getByRole('button', { name: 'Compléter le 2026-08-09' }).click();
    });

    const [habitId, date] = ecrire.toggleCheckin.mock.calls[0]!;
    expect(habitId).toBe('h1');
    expect(date).toEqual(new Date(2026, 7, 9));
  });

  it('recalcule la série affichée — le cache ne doit pas resservir l’ancienne', async () => {
    // Garde-fou du cache de mémoïsation (cf. lib/habitMemo) : compléter un jour
    // ANCIEN ne change ni le nombre de logs récents ni le plus récent d'entre
    // eux. Une signature qui ne lirait pas tout le contenu afficherait ici une
    // série périmée.
    afficher([habit()], [log('h1', '2026-08-10'), log('h1', '2026-08-11'), log('h1', '2026-08-12')]);
    await vueDetaillee();
    expect(screen.getByText('3')).toBeTruthy(); // 3 jours de suite

    await act(async () => {
      screen.getByRole('button', { name: 'Compléter le 2026-08-09' }).click();
    });

    expect(screen.getByText('4')).toBeTruthy();
  });

  it('garde justes les séries des AUTRES habitudes', async () => {
    // L'autre moitié du contrat du cache : ne recalculer que ce qui a bougé,
    // sans laisser tomber ce qui n'a pas bougé.
    afficher(
      [habit(), habit({ id: 'h2', name: 'Lecture' })],
      [log('h1', '2026-08-12'), log('h2', '2026-08-11'), log('h2', '2026-08-12')],
    );

    const lecture = screen.getByText('Lecture').closest('div[role="button"]')!;
    expect(within(lecture as HTMLElement).getByText('2 jours d’affilée')).toBeTruthy();

    await act(async () => {
      screen.getByRole('button', { name: 'Valider : Méditation' }).click(); // décoche h1
    });

    expect(within(lecture as HTMLElement).getByText('2 jours d’affilée')).toBeTruthy();
  });
});

describe('HomeScreen — semaine cliquable', () => {
  it('affiche le jour choisi, et le tap y coche l’habitude', async () => {
    // Même piège d'index que la rangée des 7 jours, sur tout l'écran cette fois.
    afficher([habit()], [log('h1', '2026-08-12')]);

    await act(async () => {
      screen.getByRole('button', { name: /^Voir le mardi 11 août, 0 sur 1/ }).click();
    });
    const valider = screen.getByRole('button', { name: 'Valider : Méditation' });
    expect(valider).toHaveProperty('ariaPressed', 'false'); // faite le 12, pas le 11

    await act(async () => {
      valider.click();
    });
    expect(ecrire.toggleCheckin.mock.calls[0]![1]).toEqual(new Date(2026, 7, 11));

    await act(async () => {
      screen.getByText('Revenir à aujourd’hui').click();
    });
    expect(screen.queryByText('Revenir à aujourd’hui')).toBeNull();
  });

  it('ne compte pas une habitude les jours où elle n’est pas prévue', () => {
    // 11 août 2026 = mardi ; l'habitude n'est prévue que le mercredi.
    afficher([habit({ frequency: { type: 'SPECIFIC_DAYS', days: [3] } })], []);
    expect(screen.getByRole('button', { name: /^Voir le mardi 11 août, 0 sur 0/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Voir le mercredi 12 août, 0 sur 1/ })).toBeTruthy();
  });

  it('sans aucune habitude, propose des modèles à adopter d’un tap', async () => {
    const onCreate = vi.fn();
    etat.habits = [];
    etat.logs = [];
    render(<HomeScreen onOpenHabit={vi.fn()} onOpenSettings={vi.fn()} onCreate={onCreate} />);
    await act(async () => {
      screen.getByText('Boire de l’eau').click();
    });
    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ id: 'eau' }));
  });
});

describe('HomeScreen — réorganisation au clavier', () => {
  it('Alt + ↓ descend l’habitude et persiste l’ordre complet', async () => {
    afficher([habit(), habit({ id: 'h2', name: 'Lecture' })], []);
    const carte = screen.getByText('Méditation').closest('div[role="button"]')!.parentElement!;

    await act(async () => {
      carte.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }),
      );
    });

    expect(ecrire.reorderHabits).toHaveBeenCalledWith(['h2', 'h1']);
  });
});

describe('HomeScreen — « 3 fois par semaine »', () => {
  // Mercredi 12 août : la semaine a commencé le lundi 10.
  const thrice = habit({ frequency: { type: 'TIMES_PER_WEEK', times: 3 } });

  it('se coche n’importe quel jour, sans rien devoir à la journée', () => {
    afficher([thrice], [log('h1', '2026-08-10')]);
    expect(screen.getByText('1 / 3 cette semaine')).toBeTruthy();
    expect(screen.getByText(/Rien d’obligatoire/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Valider : Méditation' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Voir le mercredi 12 août, 0 sur 0/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Voir le lundi 10 août, 1 sur 1/ })).toBeTruthy();
  });

  it('ne dit pas « tout est fait » quand une séance libre reste possible', () => {
    afficher([habit({ id: 'h2', name: 'Lecture' }), thrice], [log('h2', '2026-08-12')]);
    expect(screen.queryByText(/Tout est fait/)).toBeNull();
    expect(screen.getByText(/Plus rien d’obligatoire/)).toBeTruthy();
  });

  it('reste affichée une fois la semaine tenue', () => {
    afficher([thrice], ['2026-08-10', '2026-08-11', '2026-08-12'].map((d) => log('h1', d)));
    expect(screen.getByText('3 / 3 cette semaine')).toBeTruthy();
    expect(screen.getByText('3 fois d’affilée')).toBeTruthy();
    expect(screen.getByText(/Tout est fait/)).toBeTruthy();
  });
});
