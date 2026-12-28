import { useEffect, useState } from 'react';
import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type {
  PrivateJournalEntry,
  StoredPrivateJournalEntry,
  PrivateJournalEntryPayload,
} from '../db/types.ts';
import { encryptJson, decryptJson, checkVerifier } from '../lib/vaultCrypto.ts';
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
  await db.transaction('rw', [db.privateHabits, db.privateJournalEntries, db.vault], async () => {
    const vault = await db.vault.get('default');
    if (vault && !await Dexie.waitFor(checkVerifier(key, vault.verifier))) throw new Error('Le coffre a changé. Verrouille-le puis déverrouille-le.');
    if (habitId && !await db.privateHabits.get(habitId)) throw new Error('Cette habitude a été supprimée. Choisis une autre habitude ou aucune.');
    const payload: PrivateJournalEntryPayload = { text, ...(habitId ? { habitId } : {}) };
    const { iv, cipher } = await Dexie.waitFor(encryptJson(key, payload));
    await db.privateJournalEntries.add({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), iv, cipher });
  });
}

/** Rend la ligne retirée, toujours CHIFFRÉE : la remettre ne demande pas la clé. */
interface JournalUndo {
  row: StoredPrivateJournalEntry;
  habitId?: string;
  detached?: StoredPrivateJournalEntry;
  vaultIdentity: string;
}

export async function deleteJournalEntry(key: CryptoKey, id: string): Promise<JournalUndo | undefined> {
  return db.transaction('rw', [db.privateJournalEntries, db.vault], async () => {
    const row = await db.privateJournalEntries.get(id);
    if (!row) return undefined;
    const payload = await Dexie.waitFor(decryptJson<PrivateJournalEntryPayload>(key, row));
    const { habitId, ...note } = payload;
    const detached = habitId ? { ...row, ...await Dexie.waitFor(encryptJson(key, note)) } : undefined;
    const vaultIdentity = JSON.stringify(await db.vault.get('default')) ?? '';
    await db.privateJournalEntries.delete(id);
    return { row, ...(habitId && detached ? { habitId, detached } : {}), vaultIdentity };
  });
}

export async function restoreJournalEntry(token: JournalUndo): Promise<void> {
  await db.transaction('rw', [db.privateJournalEntries, db.privateHabits, db.vault], async () => {
    if ((JSON.stringify(await db.vault.get('default')) ?? '') !== token.vaultIdentity) throw new Error('Le coffre a changé. Annulation impossible.');
    const missing = token.habitId && !await db.privateHabits.get(token.habitId);
    // Les deux variantes sont déjà chiffrées : aucun callback global ne garde la clé.
    await db.privateJournalEntries.add(missing ? token.detached! : token.row);
  });
}
