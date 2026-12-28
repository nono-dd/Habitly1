// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { act } from 'react';
import { subDays } from 'date-fns';
import type { Habit, HabitLog } from '../../db/types.ts';
import { dayKey } from '../../lib/frequency.ts';

/**
 * Écran Stats — les agrégations elles-mêmes (`lib/stats`, `lib/correlations`,
 * `lib/streaks`) ont chacune leurs tests purs ; ce qui manquait ici est le
 * câblage : la bonne référence de date (`useToday`), la bonne période
 * sélectionnée, transmises aux bonnes fonctions.
 *
 * Horloge système figée loin d'`AUJOURD_HUI` : si un calcul retombait sur
 * `new Date()` au lieu de la date de `useToday`, les pourcentages afficherait
 * une valeur différente de celle calculée à la main ci-dessous.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

const etat = vi.hoisted(() => ({
  habits: [] as unknown[],
  logs: [] as unknown[],
}));

vi.mock('../../hooks/useHabits.ts', () => ({ useAllHabits: () => etat.habits }));
vi.mock('../../hooks/useHabitLogs.ts', async (importOriginal) => {
  const reel = await importOriginal<typeof import('../../hooks/useHabitLogs.ts')>();
  return { ...reel, useAllLogs: () => etat.logs };
});
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { StatsScreen } from './StatsScreen.tsx';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Sport',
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

/** Valeur d'une carte résumé, lue via son libellé (plusieurs cartes affichent
 *  la même valeur numérique — impossible à distinguer par simple `getByText`). */
function summaryCard(label: string): string {
  return screen.getByText(label).previousElementSibling?.textContent ?? '';
}

/** `n` jours consécutifs se terminant à `AUJOURD_HUI` inclus (yyyy-MM-dd). */
function lastDays(n: number): string[] {
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) days.push(dayKey(subDays(AUJOURD_HUI, i)));
  return days;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('StatsScreen — taux et record de série', () => {
  it('calcule le taux sur 30 j et le record de série à la date affichée', () => {
    // 5 jours consécutifs se terminant à AUJOURD_HUI : streak actuelle et
    // meilleure série valent 5 ; sur les 30 jours clos, 4/30 donnent 13 %.
    etat.habits = [habit()];
    etat.logs = lastDays(5).map((d) => log('h1', d));

    render(<StatsScreen onOpenActivity={vi.fn()} onOpenYear={vi.fn()} />);

    const row = screen.getByText('Sport').closest('div')!;
    expect(within(row).getByText('13 %')).toBeTruthy();
    // Le taux ne va jamais sans ce qu'il résume.
    expect(screen.getByText('4 sur 30')).toBeTruthy();
    expect(screen.getByText(/Fait 4 fois sur 30 prévues/)).toBeTruthy();
    expect(summaryCard('Record série')).toBe('5');
  });

  it('bascule sur 7 j : le taux affiché change en conséquence', async () => {
    // Sur les 7 jours terminés, 4 réalisations donnent 57 %.
    etat.habits = [habit()];
    etat.logs = lastDays(5).map((d) => log('h1', d));

    render(<StatsScreen onOpenActivity={vi.fn()} onOpenYear={vi.fn()} />);
    await act(async () => {
      screen.getByText('7 j').click();
    });

    const row = screen.getByText('Sport').closest('div')!;
    expect(within(row).getByText('57 %')).toBeTruthy();
  });

  it('sans aucune habitude, affiche les états vides plutôt que de planter', () => {
    etat.habits = [];
    etat.logs = [];
    render(<StatsScreen onOpenActivity={vi.fn()} onOpenYear={vi.fn()} />);
    expect(screen.getByText('Aucune habitude.')).toBeTruthy();
  });
});

describe('StatsScreen — corrélations', () => {
  it('détecte deux habitudes toujours faites ensemble', () => {
    // 15 derniers jours : les deux faites ensemble ; avant, ni l'une ni l'autre
    // (habitudes créées début janvier) -> corrélation positive parfaite.
    const a = habit({ id: 'a', name: 'Sport' });
    const b = habit({ id: 'b', name: 'Protéines' });
    etat.habits = [a, b];
    const together = lastDays(15);
    etat.logs = [...together.map((d) => log('a', d)), ...together.map((d) => log('b', d))];

    render(<StatsScreen onOpenActivity={vi.fn()} onOpenYear={vi.fn()} />);

    expect(
      screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Quand tu fais « Sport », tu fais aussi « Protéines » 100 % du temps (contre 0 % sinon).'),
    ).toBeTruthy();
  });
});

describe('StatsScreen — ne rien dire de faux', () => {
  it('sans rien de coché, aucun jour n’est « le meilleur »', () => {
    etat.habits = [habit()];
    etat.logs = [];
    render(<StatsScreen onOpenActivity={vi.fn()} onOpenYear={vi.fn()} />);
    expect(screen.queryByText(/Ta régularité est la plus élevée/)).toBeNull();
  });

  it('avec un vrai écart, le meilleur jour est nommé', () => {
    etat.habits = [habit()];
    etat.logs = [log('h1', '2026-08-10')]; // un lundi
    render(<StatsScreen onOpenActivity={vi.fn()} onOpenYear={vi.fn()} />);
    expect(screen.getByText(/Ta régularité est la plus élevée/).textContent).toContain('lundi');
  });

  it('sur sept jours, un seul lundi ne fait pas un « meilleur jour »', async () => {
    etat.habits = [habit()];
    etat.logs = [log('h1', '2026-08-10')];
    render(<StatsScreen onOpenActivity={vi.fn()} onOpenYear={vi.fn()} />);
    await act(async () => {
      screen.getByText('7 j').click();
    });
    expect(screen.queryByText(/Ta régularité est la plus élevée/)).toBeNull();
  });
});
