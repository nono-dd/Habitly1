// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useSettled } from './useSettled.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('useSettled', () => {
  it('attend le calme, et chaque changement fait repartir l’attente', () => {
    const { result, rerender } = renderHook(({ v }) => useSettled(v, 'jour', 1000), { initialProps: { v: '' } });
    rerender({ v: 'a' });
    act(() => vi.advanceTimersByTime(800));
    rerender({ v: 'a b' });
    act(() => vi.advanceTimersByTime(800));
    expect(result.current).toBe('');
    act(() => vi.advanceTimersByTime(300));
    expect(result.current).toBe('a b');
  });

  it('un autre jour s’applique aussitôt', () => {
    const { result, rerender } = renderHook(({ v, c }) => useSettled(v, c), { initialProps: { v: 'a', c: 'lundi' } });
    rerender({ v: 'b', c: 'mardi' });
    expect(result.current).toBe('b');
  });
});
