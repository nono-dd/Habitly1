import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type {
  PrivateJournalEntry,
  StoredPrivateJournalEntry,
  PrivateJournalEntryPayload,
} from '../db/types.ts';
import { encryptJson, decryptJson } from '../lib/vaultCrypto.ts';
import { useVault } from './useVault.tsx';

async function toEntry(row: StoredPrivateJournalEntry, key: CryptoKey): Promise<PrivateJournalEntry> {
  const payload = await decryptJson<PrivateJournalEntryPayload>(key, row);
  return { id: row.id, createdAt: row.createdAt, ...payload };
}

/** Entrées de journal privé, les plus récentes en premier. */
export function usePrivateJournal(): PrivateJournalEntry[] | undefined {
  const { key } = useVault();
  const encrypted = useLiveQuery(() => db.privateJournalEntries.orderBy('createdAt').reverse().toArray(), []);
  const [decrypted, setDecrypted] = useState<PrivateJournalEntry[] | undefined>(undefined);

  useEffect(() => {
    if (!key || !encrypted) {
      setDecrypted(undefined);
      return;
    }
    let cancelled = false;
    Promise.all(encrypted.map((row) => toEntry(row, key)))
      .then((entries) => {
        if (!cancelled) setDecrypted(entries);
      })
      .catch(() => {
        if (!cancelled) setDecrypted([]);
      });
    return () => {
      cancelled = true;
    };
  }, [key, encrypted]);

  return decrypted;
}

export async function addJournalEntry(key: CryptoKey, text: string, habitId?: string): Promise<void> {
  const payload: PrivateJournalEntryPayload = { text, ...(habitId ? { habitId } : {}) };
  const { iv, cipher } = await encryptJson(key, payload);
  await db.privateJournalEntries.add({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), iv, cipher });
}

/** Rend la ligne retirée, toujours CHIFFRÉE : la remettre ne demande pas la clé. */
export async function deleteJournalEntry(id: string): Promise<StoredPrivateJournalEntry | undefined> {
  return db.transaction('rw', db.privateJournalEntries, async () => {
    const row = await db.privateJournalEntries.get(id);
    await db.privateJournalEntries.delete(id);
    return row;
  });
}

export async function restoreJournalEntry(row: StoredPrivateJournalEntry): Promise<void> {
  await db.privateJournalEntries.put(row);
}
