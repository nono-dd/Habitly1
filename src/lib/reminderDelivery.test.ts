import { describe, expect, it, vi } from 'vitest';
import { createReminderDelivery } from './reminderDelivery.ts';

const now = new Date(2026, 7, 12, 10);
const a = 'a@2026-08-12', b = 'b@2026-08-12';

describe('livraison de rappels', () => {
  it('réessaie un échec et ne marque que la notification acceptée', async () => {
    let stored = '{';
    const delivery = createReminderDelivery(() => stored, value => { stored = value; });
    const show = vi.fn<() => Promise<void>>().mockRejectedValueOnce(new Error('refus')).mockResolvedValue(undefined);
    expect(await delivery.deliver([a], now, show)).toBe(false);
    expect(delivery.known(now).has(a)).toBe(false);
    expect(await delivery.deliver([a], now, show)).toBe(true);
    expect(JSON.parse(stored)).toEqual([a]);
    expect(await delivery.deliver([a], now, show)).toBe(false);
    expect(show).toHaveBeenCalledTimes(2);
  });

  it('ne répète pas une demande en cours, fusionne les écritures et filtre la corruption', async () => {
    let stored = JSON.stringify([null, 1, 'a@2026-08-11']);
    const delivery = createReminderDelivery(() => stored, value => { stored = value; });
    let resolve!: () => void;
    const show = vi.fn(() => new Promise<void>(done => { resolve = done; }));
    const first = delivery.deliver([a], now, show);
    expect(await delivery.deliver([a], now, show)).toBe(false);
    stored = JSON.stringify([b]);
    resolve();
    expect(await first).toBe(true);
    expect(new Set(JSON.parse(stored))).toEqual(new Set([a,b]));
    expect(show).toHaveBeenCalledTimes(1);
  });

  it('fonctionne en mémoire si le stockage est indisponible', async () => {
    const fail = () => { throw new Error('stockage'); };
    const delivery = createReminderDelivery(fail, fail);
    const show = vi.fn(async () => {});
    expect(await delivery.deliver([a,b], now, show)).toBe(true);
    expect(await delivery.deliver([a,b], now, show)).toBe(false);
    expect(show).toHaveBeenCalledTimes(1);
  });
});
