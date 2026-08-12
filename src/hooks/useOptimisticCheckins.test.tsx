// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';
import type { HabitLog } from '../db/types.ts';
import { pendingKey } from '../lib/optimisticCheckins.ts';

// Isole le hook de Dexie : seule l'orchestration est testée ici, l'écriture
// elle-même appartient à useHabitLogs.
vi.mock('./useHabitLogs.ts', () => ({ toggleCheckin: vi.fn() }));
import { toggleCheckin } from './useHabitLogs.ts';
import { useOptimisticCheckins } from './useOptimisticCheckins.ts';

const ecriture = vi.mocked(toggleCheckin);

const JOUR = new Date(2026, 7, 11); // 11 août 2026, heure locale
const CLE = pendingKey('h1', '2026-08-11');

const log = (habitId: string, date: string): HabitLog => ({
  id: `${habitId}-${date}`,
  habitId,
  date,
  createdAt: '2026-08-11T08:00:00.000Z',
});

/** Promesse dont le test décide du dénouement. */
function differee() {
  let resoudre!: () => void;
  let rejeter!: (e: unknown) => void;
  const promesse = new Promise<void>((res, rej) => {
    resoudre = res;
    rejeter = rej;
  });
  return { promesse, resoudre, rejeter };
}

type Props = { logs: HabitLog[] | undefined };

// `initialProps` explicitement typé : sans cela le paramètre par défaut fait
// inférer `HabitLog[]`, et `rerender({ logs: undefined })` ne compilerait plus.
const monter = (logs: HabitLog[] | undefined = []) => {
  const initialProps: Props = { logs };
  return renderHook(({ logs }: Props) => useOptimisticCheckins(logs), { initialProps });
};

// Corps de bloc obligatoire : `mockReset()` renvoie le mock, et Vitest prend une
// fonction retournée par un hook pour un teardown — il l'appellerait puis
// attendrait la promesse ainsi produite, qui ne se résout jamais.
beforeEach(() => {
  ecriture.mockReset();
});
afterEach(() => {
  cleanup();
});

describe('useOptimisticCheckins', () => {
  it('inscrit l’état visé dès le tap, avant toute écriture', () => {
    ecriture.mockReturnValue(differee().promesse);
    const { result } = monter([]);

    act(() => result.current.toggle('h1', JOUR, true));

    expect(result.current.pending.get(CLE)).toEqual({
      habitId: 'h1',
      date: '2026-08-11',
      done: true,
    });
    expect(ecriture).toHaveBeenCalledWith('h1', JOUR);
  });

  it('NE lève PAS l’attente quand l’écriture répond : la base fait foi', async () => {
    const { promesse, resoudre } = differee();
    ecriture.mockReturnValue(promesse);
    const { result } = monter([]);

    act(() => result.current.toggle('h1', JOUR, true));
    await act(async () => {
      resoudre();
      await promesse;
    });

    // L'écriture a répondu mais `logs` n'a pas encore été resservi : lever
    // l'attente ici ferait clignoter l'ancien état le temps d'une frame.
    expect(result.current.pending.has(CLE)).toBe(true);
  });

  it('lève l’attente dès que les logs portent l’état visé', async () => {
    const { promesse, resoudre } = differee();
    ecriture.mockReturnValue(promesse);
    const { result, rerender } = monter([]);

    act(() => result.current.toggle('h1', JOUR, true));
    await act(async () => {
      resoudre();
      await promesse;
    });
    expect(result.current.pending.has(CLE)).toBe(true);

    await act(async () => rerender({ logs: [log('h1', '2026-08-11')] }));
    expect(result.current.pending.size).toBe(0);
  });

  it('décochage : l’attente tombe quand le log a disparu de la base', async () => {
    const { promesse, resoudre } = differee();
    ecriture.mockReturnValue(promesse);
    const { result, rerender } = monter([log('h1', '2026-08-11')]);

    act(() => result.current.toggle('h1', JOUR, false));
    await act(async () => {
      resoudre();
      await promesse;
    });
    expect(result.current.pending.get(CLE)?.done).toBe(false);

    await act(async () => rerender({ logs: [] }));
    expect(result.current.pending.size).toBe(0);
  });

  it('ne lève pas l’attente sur un état de base qui contredit encore l’intention', async () => {
    const { promesse, resoudre } = differee();
    ecriture.mockReturnValue(promesse);
    const { result, rerender } = monter([]);

    act(() => result.current.toggle('h1', JOUR, true));
    await act(async () => {
      resoudre();
      await promesse;
    });
    // Relecture sans le log visé (autre habitude modifiée entre-temps).
    await act(async () => rerender({ logs: [log('h2', '2026-08-11')] }));

    expect(result.current.pending.has(CLE)).toBe(true);
  });

  it('échec d’écriture : l’affichage optimiste est annulé et l’erreur remonte', async () => {
    const { promesse, rejeter } = differee();
    ecriture.mockReturnValue(promesse);
    const { result } = monter([]);

    act(() => result.current.toggle('h1', JOUR, true));
    expect(result.current.pending.has(CLE)).toBe(true);

    await act(async () => {
      rejeter(new Error('quota'));
      await promesse.catch(() => {});
    });

    expect(result.current.pending.size).toBe(0);
    expect(result.current.error).toMatch(/n’a pas pu être enregistré/);

    act(() => result.current.dismissError());
    expect(result.current.error).toBeNull();
  });

  it('double tap : la dernière intention gagne et survit à la réponse de la première', async () => {
    const premiere = differee();
    const seconde = differee();
    ecriture.mockReturnValueOnce(premiere.promesse).mockReturnValueOnce(seconde.promesse);
    const { result, rerender } = monter([]);

    act(() => result.current.toggle('h1', JOUR, true));
    act(() => result.current.toggle('h1', JOUR, false));
    expect(result.current.pending.get(CLE)?.done).toBe(false);

    // La première écriture répond, la seconde est encore en vol : l'attente tient.
    await act(async () => {
      premiere.resoudre();
      await premiere.promesse;
    });
    await act(async () => rerender({ logs: [log('h1', '2026-08-11')] }));
    expect(result.current.pending.get(CLE)?.done).toBe(false);

    // La seconde répond et la base finit décochée : l'attente tombe.
    await act(async () => {
      seconde.resoudre();
      await seconde.promesse;
    });
    await act(async () => rerender({ logs: [] }));
    expect(result.current.pending.size).toBe(0);
  });

  it('logs non chargés (undefined) : aucune réconciliation, l’attente tient', async () => {
    const { promesse, resoudre } = differee();
    ecriture.mockReturnValue(promesse);
    const { result, rerender } = monter(undefined);

    act(() => result.current.toggle('h1', JOUR, true));
    await act(async () => {
      resoudre();
      await promesse;
    });
    await act(async () => rerender({ logs: undefined }));

    expect(result.current.pending.has(CLE)).toBe(true);
  });
});
