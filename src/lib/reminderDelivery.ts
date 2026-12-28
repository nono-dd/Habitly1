import { pruneNotifiedKeys } from './reminders.ts';

/** L'échec d'une notification ne vaut pas livraison. La mémoire locale protège
 * aussi des répétitions dans l'onglet si le stockage persistant est indisponible. */
export function createReminderDelivery(read: () => string | null, write: (value: string) => void) {
  const delivered = new Set<string>();
  const pending = new Set<string>();

  function known(now: Date): Set<string> {
    let parsed: unknown;
    try { parsed = JSON.parse(read() ?? '[]'); } catch { parsed = []; }
    const stored = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
    const keys = pruneNotifiedKeys([...stored, ...delivered], now);
    delivered.clear();
    for (const key of keys) delivered.add(key);
    return new Set([...delivered, ...pending]);
  }

  async function deliver(keys: string[], now: Date, show: () => Promise<void>): Promise<boolean> {
    const already = known(now);
    const fresh = [...new Set(keys)].filter(key => !already.has(key));
    if (!fresh.length) return false;
    for (const key of fresh) pending.add(key);
    try {
      await show();
      // Relire pour préserver les écritures intervenues pendant l'appel OS.
      known(now);
      for (const key of fresh) delivered.add(key);
      try { write(JSON.stringify([...delivered])); } catch { /* mémoire de secours */ }
      return true;
    } catch {
      return false;
    } finally {
      for (const key of fresh) pending.delete(key);
    }
  }

  return { known, deliver };
}
