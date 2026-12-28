// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { preparedScreen, prepareWhenIdle } from './preparedScreen.ts';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('Préparation différée', () => {
  it('partage le même chargement simultané et réessaie après un échec', async () => {
    const component = () => null;
    const load = vi.fn<() => Promise<typeof component>>().mockRejectedValueOnce(new Error('hors ligne')).mockResolvedValue(component);
    const screen = preparedScreen(load);
    const first = screen.prepare();
    expect(screen.prepare()).toBe(first);
    await expect(first).rejects.toThrow('hors ligne');
    await expect(screen.prepare()).resolves.toBe(component);
    await expect(screen.prepare()).resolves.toBe(component);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('un écran indisponible ne bloque pas les autres, ni ne déclare tous les écrans prêts', async () => {
    vi.useFakeTimers();
    const failed = vi.fn(async () => { throw new Error('indisponible'); });
    const next = vi.fn(async () => {});
    const ready = vi.fn();
    const cancel = prepareWhenIdle([{ prepare: failed }, { prepare: next }], ready);
    await vi.runAllTimersAsync();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(ready).not.toHaveBeenCalled();
    cancel();
  });
  it('respecte la préférence économie de données sans lancer de chargement spéculatif', () => {
    const previous = Object.getOwnPropertyDescriptor(navigator, 'connection');
    Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
    try {
      const prepare = vi.fn(async () => {}), ready = vi.fn();
      const cancel = prepareWhenIdle([{ prepare }], ready);
      expect(prepare).not.toHaveBeenCalled();
      expect(ready).not.toHaveBeenCalled();
      cancel();
    } finally {
      if (previous) Object.defineProperty(navigator, 'connection', previous);
      else Reflect.deleteProperty(navigator, 'connection');
    }
  });
});
