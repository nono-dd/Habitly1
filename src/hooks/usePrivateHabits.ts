import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Habit, StoredPrivateHabit, PrivateHabitPayload } from '../db/types.ts';
import type { HabitDraft } from './useHabits.ts';
import { encryptJson, decryptJson } from '../lib/vaultCrypto.ts';
import { useVault } from './useVault.tsx';

/**
 * Accès aux habitudes privées (section chiffrée, phase 4). Miroir de
 * `useHabits.ts`, mais le contenu (name, icon, color, frequency, tracking) est
 * chiffré — `id`/`createdAt`/`archived`/`activeTimerStartedAt` restent en clair
 * (métadonnées nécessaires pour trier/filtrer sans déchiffrer, cf. plan).
 */

async function toHabit(row: StoredPrivateHabit, key: CryptoKey): Promise<Habit> {
  const payload = await decryptJson<PrivateHabitPayload>(key, row);
  return {
    id: row.id,
    createdAt: row.createdAt,
    archived: row.archived,
    activeTimerStartedAt: row.activeTimerStartedAt,
    ...payload,
  };
}

/** Déchiffre par lot une liste d'habitudes privées chiffrées. Ne throw jamais :
 *  `undefined` tant que verrouillé ou en chargement, `[]` sur échec inattendu. */
function useDecryptedHabits(archived: boolean): Habit[] | undefined {
  const { key } = useVault();
  const encrypted = useLiveQuery(
    () => db.privateHabits.orderBy('createdAt').filter((h) => h.archived === archived).toArray(),
    [archived],
  );
  const [decrypted, setDecrypted] = useState<Habit[] | undefined>(undefined);

  useEffect(() => {
    if (!key || !encrypted) {
      setDecrypted(undefined);
      return;
    }
    let cancelled = false;
    Promise.all(encrypted.map((row) => toHabit(row, key)))
      .then((habits) => {
        if (!cancelled) setDecrypted(habits);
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

export function usePrivateHabits(): Habit[] | undefined {
  return useDecryptedHabits(false);
}

export function usePrivateArchivedHabits(): Habit[] | undefined {
  return useDecryptedHabits(true);
}

export async function createPrivateHabit(key: CryptoKey, draft: HabitDraft): Promise<string> {
  const id = crypto.randomUUID();
  const { iv, cipher } = await encryptJson(key, draft satisfies PrivateHabitPayload);
  await db.privateHabits.add({
    id,
    createdAt: new Date().toISOString(),
    archived: false,
    activeTimerStartedAt: null,
    iv,
    cipher,
  });
  return id;
}

export async function updatePrivateHabit(
  key: CryptoKey,
  id: string,
  changes: Partial<HabitDraft>,
): Promise<void> {
  const row = await db.privateHabits.get(id);
  if (!row) return;
  const current = await decryptJson<PrivateHabitPayload>(key, row);
  const { iv, cipher } = await encryptJson(key, { ...current, ...changes });
  await db.privateHabits.update(id, { iv, cipher });
}

export async function archivePrivateHabit(id: string): Promise<void> {
  await db.privateHabits.update(id, { archived: true });
}

export async function unarchivePrivateHabit(id: string): Promise<void> {
  await db.privateHabits.update(id, { archived: false });
}

/** `activeTimerStartedAt` est en clair (cf. types.ts) : pas besoin de la clé pour
 *  démarrer/annuler un chronomètre, seulement pour l'arrêter (cf. usePrivateHabitLogs.ts,
 *  qui écrit la valeur cumulée chiffrée). */
export async function startPrivateTimer(habitId: string): Promise<void> {
  await db.privateHabits.update(habitId, { activeTimerStartedAt: new Date().toISOString() });
}

export async function cancelPrivateTimer(habitId: string): Promise<void> {
  await db.privateHabits.update(habitId, { activeTimerStartedAt: null });
}
