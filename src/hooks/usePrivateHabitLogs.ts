import { useEffect, useState } from 'react';
import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type {
  HabitLog,
  StoredPrivateHabitLog,
  PrivateHabitLogPayload,
  PrivateHabitPayload,
  TrackingType,
} from '../db/types.ts';
import { dayKey } from '../lib/frequency.ts';
import {
  correctQuantity,
  currentTarget,
  emptyDayWithNote,
  timerResult,
  timerState,
  trackingOf,
} from '../lib/tracking.ts';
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

/** Check-ins d'une habitude pour un jour : un seul, sauf doublon hérité d'avant
 *  les écritures transactionnelles ci-dessous. */
function dayRows(habitId: string, date: Date) {
  return db.privateHabitLogs.where('[habitId+date]').equals([habitId, dayKey(date)]);
}

/**
 * Lit, déchiffre, transforme et réécrit le check-in d'un jour, d'un seul tenant :
 * dans une transaction, deux gestes simultanés s'enchaînent au lieu de lire tous
 * deux « aucun check-in » et d'en créer chacun un. `Dexie.waitFor` la garde
 * ouverte pendant le chiffrement, qui n'est pas une opération Dexie.
 *
 * `next` reçoit la charge utile actuelle et renvoie la nouvelle, EN ENTIER (pas
 * de patch partiel possible dans un blob AES-GCM), `undefined` pour ne rien
 * écrire, ou `null` pour supprimer le check-in.
 */
async function rewriteLog(
  key: CryptoKey,
  habitId: string,
  date: Date,
  next: (current: PrivateHabitLogPayload | undefined) => PrivateHabitLogPayload | null | undefined,
): Promise<void> {
  await db.transaction('rw', db.privateHabitLogs, async () => {
    const existing = await dayRows(habitId, date).first();
    const payload = next(
      existing && (await Dexie.waitFor(decryptJson<PrivateHabitLogPayload>(key, existing))),
    );
    if (payload === undefined) return;
    if (payload === null) {
      await dayRows(habitId, date).delete();
      return;
    }
    const { iv, cipher } = await Dexie.waitFor(encryptJson(key, payload));
    if (existing) await db.privateHabitLogs.update(existing.id, { iv, cipher });
    else await db.privateHabitLogs.add({ id: crypto.randomUUID(), habitId, date: dayKey(date), iv, cipher });
  });
}

/** Suivi d'une habitude privée, déchiffré depuis la base. */
async function trackingOfPrivate(key: CryptoKey, habitId: string): Promise<TrackingType | undefined> {
  const row = await db.privateHabits.get(habitId);
  return row && trackingOf(await decryptJson<PrivateHabitPayload>(key, row));
}

export async function togglePrivateCheckin(key: CryptoKey, habitId: string, date: Date): Promise<void> {
  const payload: PrivateHabitLogPayload = { createdAt: new Date().toISOString() };
  const { iv, cipher } = await encryptJson(key, payload);
  await db.transaction('rw', db.privateHabitLogs, async () => {
    // Suppression de TOUTES les lignes du jour : un doublon hérité rendrait sinon
    // le jour impossible à décocher.
    if ((await dayRows(habitId, date).delete()) > 0) return;
    await db.privateHabitLogs.add({ id: crypto.randomUUID(), habitId, date: dayKey(date), iv, cipher });
  });
}

/**
 * Ajoute une valeur au total du jour (cumul, pas remplacement — cf. CLAUDE.md).
 * Une note fournie remplace la précédente. La cible est figée au premier apport,
 * comme côté public (cf. `HabitLog.target`).
 */
export async function addPrivateQuantityValue(
  key: CryptoKey,
  habitId: string,
  date: Date,
  amount: number,
  note?: string,
): Promise<void> {
  const tracking = await trackingOfPrivate(key, habitId);
  await rewriteLog(key, habitId, date, (current) => {
    const target = current?.target ?? (tracking && currentTarget(tracking));
    return {
      ...current,
      createdAt: new Date().toISOString(),
      value: (current?.value ?? 0) + amount,
      ...(target !== undefined ? { target } : {}),
      ...(note !== undefined ? { note } : {}),
    };
  });
}

/** Corrige le total d'un jour — pendant chiffré de `setQuantityValue`. */
export async function setPrivateQuantityValue(
  key: CryptoKey,
  habitId: string,
  date: Date,
  value: number,
  note?: string,
): Promise<void> {
  const tracking = await trackingOfPrivate(key, habitId);
  await rewriteLog(key, habitId, date, (current) => {
    const entry = note === undefined ? current : { ...current, note };
    const next = correctQuantity(entry, value, tracking);
    return next && { ...next, createdAt: new Date().toISOString() };
  });
}

/**
 * Coche / décoche une étape d'une habitude CHECKLIST privée — pendant chiffré de
 * `toggleChecklistItem`. L'appelant fournit le nombre d'étapes (`itemCount`) de
 * l'habitude DÉCHIFFRÉE qu'il affiche.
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
  await rewriteLog(key, habitId, date, (current) => {
    const checked = current?.checkedItems ?? [];
    const next = checked.includes(itemId)
      ? checked.filter((i) => i !== itemId)
      : [...checked, itemId];
    return {
      ...current,
      createdAt: new Date().toISOString(),
      checkedItems: next,
      value: next.length,
      // Cible figée au premier check-in du jour, jamais redéfinie ensuite.
      target: current?.target ?? itemCount,
    };
  });
}

/** Mêmes règles que `setNote` côté public, y compris sans check-in ce jour-là. */
export async function setPrivateNote(key: CryptoKey, habitId: string, date: Date, note: string): Promise<void> {
  const tracking = await trackingOfPrivate(key, habitId);
  await rewriteLog(key, habitId, date, (current) => {
    if (current) return { ...current, note };
    const empty = emptyDayWithNote(tracking, note);
    return empty ? { ...empty, createdAt: new Date().toISOString() } : undefined;
  });
}

/** Arrête le chronomètre et ajoute (cumul) son résultat au total du jour — mêmes
 *  règles que côté public (cf. `timerResult`). L'état du chrono est en clair,
 *  l'unité et l'objectif sont déchiffrés depuis l'habitude. */
export async function stopPrivateTimer(key: CryptoKey, habitId: string, note?: string): Promise<void> {
  const habit = await db.privateHabits.get(habitId);
  if (!habit || timerState(habit) === 'idle') return;
  const tracking = trackingOf(await decryptJson<PrivateHabitPayload>(key, habit));
  const { value, at } = timerResult(habit, tracking, new Date());
  await db.privateHabits.update(habitId, (h) => {
    h.activeTimerStartedAt = null;
    delete h.timerAccumulatedMs;
  });
  if (value > 0) await addPrivateQuantityValue(key, habitId, at, value, note);
}
