// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, cleanup, act } from '@testing-library/react';
import { useWriteErrors } from './useWriteErrors.ts';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** jsdom n'implémente pas `PromiseRejectionEvent` : un Event portant `reason`
 *  suffit, le hook ne lit rien d'autre. */
function rejetNonGere(reason: unknown) {
  const ev = new Event('unhandledrejection');
  Object.defineProperty(ev, 'reason', { value: reason });
  return ev;
}

describe('useWriteErrors', () => {
  it('reste muet tant qu’aucune écriture n’échoue', () => {
    const { result } = renderHook(() => useWriteErrors());
    expect(result.current.message).toBeNull();
  });

  it('signale une promesse rejetée sans gestionnaire', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useWriteErrors());

    act(() => {
      window.dispatchEvent(rejetNonGere(new Error('QuotaExceededError')));
    });

    expect(result.current.message).toMatch(/n’a pas pu être enregistré/);
  });

  it('journalise la cause pour le diagnostic', () => {
    const journal = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cause = new Error('base fermée');
    const { result } = renderHook(() => useWriteErrors());

    act(() => {
      window.dispatchEvent(rejetNonGere(cause));
    });

    expect(journal).toHaveBeenCalledWith(expect.stringContaining('Écriture'), cause);
    expect(result.current.message).not.toBeNull();
  });

  it('le message se referme', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = renderHook(() => useWriteErrors());

    act(() => {
      window.dispatchEvent(rejetNonGere('oups'));
    });
    expect(result.current.message).not.toBeNull();

    act(() => result.current.dismiss());
    expect(result.current.message).toBeNull();
  });

  it('se désabonne au démontage : plus rien n’est capté', () => {
    const journal = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = renderHook(() => useWriteErrors());
    unmount();

    window.dispatchEvent(rejetNonGere(new Error('après démontage')));
    expect(journal).not.toHaveBeenCalled();
  });
});
