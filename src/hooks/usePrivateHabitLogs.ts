import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { HabitLog, StoredPrivateHabitLog, PrivateHabitLogPayload } from '../db/types.ts';
import { dayKey } from '../lib/frequency.ts';
import { elapsedValueFromMs, timerElapsedMs, timerState } from '../lib/tracking.ts';
import { encryptJson, decryptJson } from '../lib/vaultCrypto.ts';
import { useVault } from './useVault.tsx';

/** Miroir chiffré de `useHabitLogs.ts` — cf. `usePrivateHabits.ts` pour le
 *  pattern de déchiffrement par lot et son raisonnement. */

async function toLog(row: StoredPrivateHabitLog, key: CryptoKey): Promise<HabitLog> {
  const payload = await decryptJson<PrivateHabitLogPayload>(key, row);
  return { id: row.id, habitId: row.habitId, date: row.date, ...payload };
}

export function usePrivateLogs(): HabitLog[] | undefined {
  const { key } = useVault();
  const encrypted = useLiveQuery(() => db.privateHabitLogs.toArray(), []);
  const [decrypted, setDecrypted] = useState<HabitLog[] | undefined>(undefined);

  useEffect(() => {
    if (!key || !encrypted) {
      setDecrypted(undefined);
      return;
    }
    let cancelled = false;
    Promise.all(encrypted.map((row) => toLog(row, key)))
      .then((logs) => {
        if (!cancelled) setDecrypted(logs);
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

async function findRow(habitId: string, date: Date): Promise<StoredPrivateHabitLog | undefined> {
  return db.privateHabitLogs.where('[habitId+date]').equals([habitId, dayKey(date)]).first();
}

export async function togglePrivateCheckin(key: CryptoKey, habitId: string, date: Date): Promise<void> {
  const existing = await findRow(habitId, date);
  if (existing) {
    await db.privateHabitLogs.delete(existing.id);
    return;
  }
  const payload: PrivateHabitLogPayload = { createdAt: new Date().toISOString() };
  const { iv, cipher } = await encryptJson(key, payload);
  await db.privateHabitLogs.add({ id: crypto.randomUUID(), habitId, date: dayKey(date), iv, cipher });
}

/**
 * Ajoute une valeur au total du jour (cumul, pas remplacement — cf. CLAUDE.md).
 * Le blob chiffré est réécrit en entier à chaque appel (pas de patch partiel
 * possible dans un blob AES-GCM) : une note existante est explicitement reportée
 * si `note` n'est pas fourni, pour ne pas la perdre silencieusement.
 */
export async function addPrivateQuantityValue(
  key: CryptoKey,
  habitId: string,
  date: Date,
  amount: number,
  note?: string,
): Promise<void> {
  const existing = await findRow(habitId, date);
  const current = existing ? await decryptJson<PrivateHabitLogPayload>(key, existing) : undefined;
  const nextValue = (current?.value ?? 0) + amount;
  const resolvedNote = note !== undefined ? note : current?.note;
  const payload: PrivateHabitLogPayload = {
    createdAt: new Date().toISOString(),
    value: nextValue,
    ...(resolvedNote !== undefined ? { note: resolvedNote } : {}),
  };
  const { iv, cipher } = await encryptJson(key, payload);
  if (existing) await db.privateHabitLogs.update(existing.id, { iv, cipher });
  else await db.privateHabitLogs.add({ id: crypto.randomUUID(), habitId, date: dayKey(date), iv, cipher });
}

/**
 * Coche / décoche une étape d'une habitude CHECKLIST privée — pendant chiffré de
 * `toggleChecklistItem`. Comme pour le chronomètre, l'appelant fournit ce qu'il
 * faut savoir de l'habitude DÉCHIFFRÉE (`itemCount`) : ce hook ne voit que le
 * blob, il ne peut pas lire les étapes lui-même.
 *
 * `value` reste le miroir du nombre d'étapes cochées, exactement comme côté
 * public — c'est ce qui laisse séries, heatmap et stats fonctionner sans savoir
 * que ce type de suivi existe.
 */
export async function togglePrivateChecklistItem(
  key: CryptoKey,
  habitId: string,
  date: Date,
  itemId: string,
  itemCount: number,
): Promise<void> {
  const existing = await findRow(habitId, date);
  const current = existing ? await decryptJson<PrivateHabitLogPayload>(key, existing) : undefined;
  const checked = current?.checkedItems ?? [];
  const next = checked.includes(itemId)
    ? checked.filter((i) => i !== itemId)
    : [...checked, itemId];
  const payload: PrivateHabitLogPayload = {
    ...current,
    createdAt: new Date().toISOString(),
    checkedItems: next,
    value: next.length,
    // Cible figée au premier check-in du jour, jamais redéfinie ensuite.
    target: current?.target ?? itemCount,
  };
  const { iv, cipher } = await encryptJson(key, payload);
  if (existing) await db.privateHabitLogs.update(existing.id, { iv, cipher });
  else await db.privateHabitLogs.add({ id: crypto.randomUUID(), habitId, date: dayKey(date), iv, cipher });
}

/** No-op si aucun log n'existe encore pour ce jour (cf. `setNote` public). */
export async function setPrivateNote(key: CryptoKey, habitId: string, date: Date, note: string): Promise<void> {
  const existing = await findRow(habitId, date);
  if (!existing) return;
  const current = await decryptJson<PrivateHabitLogPayload>(key, existing);
  const { iv, cipher } = await encryptJson(key, { ...current, note });
  await db.privateHabitLogs.update(existing.id, { iv, cipher });
}

/** Arrête le chronomètre : calcule l'écoulé depuis `startPrivateTimer` dans
 *  l'unité du chrono ('min' ou 's' — fournie par l'appelant, qui détient
 *  l'habitude DÉCHIFFRÉE ; ce hook ne voit que le payload chiffré), l'ajoute
 *  (cumul) au total du jour, efface `activeTimerStartedAt` (en clair). */
export async function stopPrivateTimer(
  key: CryptoKey,
  habitId: string,
  unit: string,
  note?: string,
): Promise<void> {
  const habit = await db.privateHabits.get(habitId);
  if (!habit || timerState(habit) === 'idle') return;
  // Total écoulé, banque des pauses comprise — comme côté public.
  const elapsed = elapsedValueFromMs(unit, timerElapsedMs(habit, new Date()));
  await db.privateHabits.update(habitId, (h) => {
    h.activeTimerStartedAt = null;
    delete h.timerAccumulatedMs;
  });
  if (elapsed > 0) await addPrivateQuantityValue(key, habitId, new Date(), elapsed, note);
}
