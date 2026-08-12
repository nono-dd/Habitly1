// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';
import { useAsyncAction } from './useAsyncAction.ts';

afterEach(cleanup);

/** Promesse dont le test décide du dénouement. */
function differee<T = void>() {
  let resoudre!: (v: T) => void;
  let rejeter!: (e: unknown) => void;
  const promesse = new Promise<T>((res, rej) => {
    resoudre = res;
    rejeter = rej;
  });
  return { promesse, resoudre, rejeter };
}

describe('useAsyncAction', () => {
  it('passe en attente pendant l’action puis revient au repos', async () => {
    const { promesse, resoudre } = differee();
    const { result } = renderHook(() => useAsyncAction());

    expect(result.current.busy).toBe(false);
    act(() => result.current.run(() => promesse));
    expect(result.current.busy).toBe(true);

    await act(async () => {
      resoudre();
      await promesse;
    });
    expect(result.current.busy).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('ignore les appels tant que l’action précédente tourne (double clic)', async () => {
    const { promesse, resoudre } = differee();
    let appels = 0;
    const { result } = renderHook(() => useAsyncAction());

    act(() => {
      result.current.run(() => {
        appels++;
        return promesse;
      });
      result.current.run(() => {
        appels++;
        return promesse;
      });
    });
    expect(appels).toBe(1);

    await act(async () => {
      resoudre();
      await promesse;
    });
    // Une fois libéré, un nouvel appel repasse.
    act(() => result.current.run(() => Promise.resolve()));
    expect(appels).toBe(1);
  });

  it('expose le message de l’erreur et repasse au repos', async () => {
    const { result } = renderHook(() => useAsyncAction());

    await act(async () => {
      result.current.run(() => Promise.reject(new Error('Disque plein.')));
      await Promise.resolve();
    });

    expect(result.current.error).toBe('Disque plein.');
    expect(result.current.busy).toBe(false);
  });

  it('retombe sur un message générique si la cause n’est pas une Error', async () => {
    const { result } = renderHook(() => useAsyncAction());

    await act(async () => {
      result.current.run(() => Promise.reject('oups'));
      await Promise.resolve();
    });

    expect(result.current.error).toBe('Action impossible.');
  });

  it('efface l’erreur précédente au lancement suivant', async () => {
    const { result } = renderHook(() => useAsyncAction());

    await act(async () => {
      result.current.run(() => Promise.reject(new Error('échec')));
      await Promise.resolve();
    });
    expect(result.current.error).toBe('échec');

    await act(async () => {
      result.current.run(() => Promise.resolve());
      await Promise.resolve();
    });
    expect(result.current.error).toBeNull();
  });
});
