import { useEffect, useState } from 'react';
import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import { timerElapsedMs, trackingOf } from '../lib/tracking.ts';
import {
  nextFrequencyHistory,
  pausesAfterResuming,
  targetToFreeze,
  trackingChanged,
} from '../lib/habitHistory.ts';
import { isOver } from '../lib/streaks.ts';
import type {
  Habit,
  StoredPrivateHabit,
  PrivateHabitPayload,
  PrivateHabitLogPayload,
} from '../db/types.ts';
import type { HabitDraft } from './useHabits.ts';
import { encryptJson, decryptJson } from '../lib/vaultCrypto.ts';
import { useVault } from './useVault.tsx';

/**
 * Accès aux habitudes privées (section chiffrée, phase 4). Miroir de
 * `useHabits.ts`, mais le contenu (name, icon, color, frequency, tracking) est
 * chiffré — `id`/`createdAt`/`archived`/`activeTimerStartedAt` restent en clair
 * (métadonnées nécessaires pour trier/filtrer sans déchiffrer, cf. plan), ainsi
 * que l'heure et le rythme d'un rappel (cf. `StoredPrivateHabit.reminder`).
 */

/** Ce qu'un rappel laisse en clair, et rien de plus ; `undefined` sans rappel. La date
 *  de fin n'en fait pas partie : une fois passée, c'est la prochaine ouverture de la
 *  section qui retire le rappel (cf. `syncClearReminders`). */
function clearReminder(
  payload: Pick<PrivateHabitPayload, 'reminderTime' | 'frequency' | 'endDate'>,
): StoredPrivateHabit['reminder'] {
  return payload.reminderTime && !isOver(new Date(), payload)
    ? { time: payload.reminderTime, frequency: payload.frequency }
    : undefined;
}

/** Remet la copie en clair d'accord avec le contenu chiffré : rappels d'avant son
 *  existence, ou coffre importé (l'export ne la contient pas). */
export async function syncClearReminders(
  rows: StoredPrivateHabit[],
  habits: Habit[],
): Promise<void> {
  for (const [i, row] of rows.entries()) {
    const reminder = clearReminder(habits[i]!);
    if (JSON.stringify(reminder) === JSON.stringify(row.reminder)) continue;
    // Même `iv` : la ligne n'a pas été réécrite depuis qu'on l'a déchiffrée.
    await db.privateHabits
      .where('id')
      .equals(row.id)
      .and((current) => current.iv === row.iv)
      .modify((current) => {
        if (reminder) current.reminder = reminder;
        else delete current.reminder;
      });
  }
}

async function toHabit(row: StoredPrivateHabit, key: CryptoKey): Promise<Habit> {
  const payload = await decryptJson<PrivateHabitPayload>(key, row);
  return {
    id: row.id,
    createdAt: row.createdAt,
    archived: row.archived,
    activeTimerStartedAt: row.activeTimerStartedAt,
    ...(row.timerAccumulatedMs !== undefined
      ? { timerAccumulatedMs: row.timerAccumulatedMs }
      : {}),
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
        if (cancelled) return;
        setDecrypted(habits);
        void syncClearReminders(encrypted, habits);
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
  const reminder = clearReminder(draft);
  await db.privateHabits.add({
    id,
    createdAt: new Date().toISOString(),
    archived: false,
    activeTimerStartedAt: null,
    ...(reminder ? { reminder } : {}),
    iv,
    cipher,
  });
  return id;
}

/** Pendant privé de `updateHabit` : mêmes règles (cf. lib/habitHistory), les
 *  check-ins étant rechiffrés avec leur cible figée. `Dexie.waitFor` garde la
 *  transaction ouverte pendant le chiffrement, qui n'est pas une opération Dexie. */
export async function updatePrivateHabit(
  key: CryptoKey,
  id: string,
  changes: Partial<HabitDraft>,
): Promise<void> {
  await db.transaction('rw', [db.privateHabits, db.privateHabitLogs], async () => {
    const row = await db.privateHabits.get(id);
    if (!row) return;
    const current = await Dexie.waitFor(decryptJson<PrivateHabitPayload>(key, row));

    const tracking = trackingOf(current);
    if (trackingChanged(tracking, changes.tracking)) {
      const rows = await db.privateHabitLogs.where('habitId').equals(id).toArray();
      const frozen = await Dexie.waitFor(
        Promise.all(
          rows.map(async (log) => {
            const payload = await decryptJson<PrivateHabitLogPayload>(key, log);
            const target = targetToFreeze(payload, tracking);
            if (target === undefined) return log;
            return { ...log, ...(await encryptJson(key, { ...payload, target })) };
          }),
        ),
      );
      await db.privateHabitLogs.bulkPut(frozen);
    }

    const frequencyHistory = nextFrequencyHistory(
      { ...current, createdAt: row.createdAt },
      changes.frequency,
      new Date(),
    );
    const pauses = 'endDate' in changes ? pausesAfterResuming(current, changes.endDate, new Date()) : undefined;
    const next = {
      ...current,
      ...changes,
      ...(frequencyHistory ? { frequencyHistory } : {}),
      ...(pauses ? { pauses } : {}),
    };
    const { iv, cipher } = await Dexie.waitFor(encryptJson(key, next));
    // `undefined` explicite : Dexie retire la clé quand le rappel est désactivé.
    await db.privateHabits.update(id, { iv, cipher, reminder: clearReminder(next) });
  });
}

export async function archivePrivateHabit(id: string): Promise<void> {
  await db.privateHabits.update(id, { archived: true });
}

export async function unarchivePrivateHabit(id: string): Promise<void> {
  await db.privateHabits.update(id, { archived: false });
}

/** L'état du chronomètre est en clair (cf. types.ts) : pas besoin de la clé pour
 *  démarrer / mettre en pause / reprendre / annuler, seulement pour l'arrêter
 *  (cf. usePrivateHabitLogs.ts, qui écrit la valeur cumulée chiffrée). */
export async function startPrivateTimer(habitId: string): Promise<void> {
  await db.privateHabits.update(habitId, (h) => {
    h.activeTimerStartedAt = new Date().toISOString();
    // La clé est RETIRÉE, pas mise à 0 : sa présence signale la pause.
    delete h.timerAccumulatedMs;
  });
}

/** Pendant privé de `pauseTimer` — même encodage des trois états. */
export async function pausePrivateTimer(habitId: string): Promise<void> {
  const habit = await db.privateHabits.get(habitId);
  if (!habit?.activeTimerStartedAt) return;
  await db.privateHabits.update(habitId, {
    activeTimerStartedAt: null,
    timerAccumulatedMs: timerElapsedMs(habit, new Date()),
  });
}

export async function resumePrivateTimer(habitId: string): Promise<void> {
  const habit = await db.privateHabits.get(habitId);
  if (!habit || habit.activeTimerStartedAt) return;
  await db.privateHabits.update(habitId, { activeTimerStartedAt: new Date().toISOString() });
}

export async function cancelPrivateTimer(habitId: string): Promise<void> {
  await db.privateHabits.update(habitId, (h) => {
    h.activeTimerStartedAt = null;
    delete h.timerAccumulatedMs;
  });
}
