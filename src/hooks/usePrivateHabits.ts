import { beginSession } from './timerLock.ts';
import { sessionDays, SessionDatesUnavailable, validSessionBank } from '../lib/session.ts';
import { knownTracking, reviseTracking } from '../lib/versions.ts';
import { dayKey } from '../lib/frequency.ts';
import { useEffect, useState } from 'react';
import { addDays } from 'date-fns';
import Dexie from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import { currentTarget, timerElapsedMs, timerState, trackingOf } from '../lib/tracking.ts';
import { addPause, pauseOn, removePause } from '../lib/pauses.ts';
import {
  nextFrequencyHistory,
  pausesAfterResuming,
  targetToFreeze,
  trackingChanged,
} from '../lib/habitHistory.ts';
import { isOver } from '../lib/streaks.ts';
import type {
  Habit,
  Pause,
  StoredPrivateHabit,
  PrivateHabitPayload,
  PrivateHabitLogPayload,
  PrivateJournalEntryPayload,
} from '../db/types.ts';
import type { HabitDraft } from './useHabits.ts';
import { encryptJson, decryptJson, checkVerifier } from '../lib/vaultCrypto.ts';
import { useVault } from './useVault.tsx';

/**
 * Accès aux habitudes privées (section chiffrée, phase 4). Miroir de
 * `useHabits.ts`, mais le contenu (name, icon, color, frequency, tracking) est
 * chiffré — `id`/`createdAt`/`archived`/`activeTimerStartedAt` restent en clair
 * (métadonnées nécessaires pour trier/filtrer sans déchiffrer, cf. plan), ainsi
 * que l'heure et le rythme d'un rappel (cf. `StoredPrivateHabit.reminder`).
 */

/** Ce qu'un rappel laisse en clair, et rien de plus ; `undefined` sans rappel. La date
 *  de fin et la pause n'en font pas partie : une fois passée, c'est la prochaine ouverture de la
 *  section qui retire le rappel (cf. `syncClearReminders`). */
function clearReminder(
  payload: Pick<PrivateHabitPayload, 'reminderTime' | 'frequency' | 'endDate' | 'pauses'>,
): StoredPrivateHabit['reminder'] {
  return payload.reminderTime && !isOver(new Date(), payload) && !pauseOn(payload, dayKey(new Date()))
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
  const { iv, cipher } = await encryptJson(key, { ...draft, trackingVersions: [{from: dayKey(new Date()), tracking: draft.tracking}] } satisfies PrivateHabitPayload);
  const reminder = clearReminder(draft);
  await db.transaction('rw', [db.vault, db.privateHabits], async () => {
  const vault = await db.vault.get('default');
  if (vault && !await Dexie.waitFor(checkVerifier(key, vault.verifier))) throw new Error('Le coffre a changé. Verrouille-le puis déverrouille-le.');
  await db.privateHabits.add({
    id,
    createdAt: new Date().toISOString(),
    archived: false,
    activeTimerStartedAt: null,
    ...(reminder ? { reminder } : {}),
    iv,
    cipher,
  });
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
            const known = knownTracking(current, log.date);
            if (!known && payload.target === undefined && payload.value !== undefined) {
              payload.legacyComplete ??= payload.value > 0 && payload.value >= currentTarget(tracking);
              return { ...log, ...(await encryptJson(key, payload)) };
            }
            const target = targetToFreeze(payload, known ?? tracking);
            if (target === undefined) return log;
            return { ...log, ...(await encryptJson(key, { ...payload, target })) };
          }),
        ),
      );
      await db.privateHabitLogs.bulkPut(frozen);
    }

    const today = dayKey(new Date());
    const recorded = await db.privateHabitLogs.where('[habitId+date]').equals([id,today]).count();
    const effective = new Date();
    if (recorded) effective.setDate(effective.getDate()+1);
    const frequencyHistory = nextFrequencyHistory(
      { ...current, createdAt: row.createdAt },
      changes.frequency,
      effective,
    );
    const pauses = 'endDate' in changes ? pausesAfterResuming(current, changes.endDate, new Date()) : undefined;
    const next = {
      ...current,
      ...changes,
      ...reviseTracking(current, changes.tracking, today, !!recorded),
      ...(frequencyHistory ? { frequencyHistory } : {}),
      ...(pauses ? { pauses } : {}),
    };
    const { iv, cipher } = await Dexie.waitFor(encryptJson(key, next));
    // `undefined` explicite : Dexie retire la clé quand le rappel est désactivé.
    await db.privateHabits.update(id, { iv, cipher, reminder: clearReminder(next) });
  });
}

export async function deletePrivateHabit(key:CryptoKey,id:string) {
  await db.transaction('rw',[db.privateHabits,db.privateHabitLogs,db.privateJournalEntries],async()=>{
    const habit = await db.privateHabits.get(id);
    if (!habit) return;
    await Dexie.waitFor(decryptJson(key, habit));
    // Les références du journal sont chiffrées. Tout échec annule la suppression.
    const entries=await db.privateJournalEntries.toArray();
    for(const entry of entries){
      const payload=await Dexie.waitFor(decryptJson<PrivateJournalEntryPayload>(key,entry));
      if(payload.habitId!==id) continue;
      delete payload.habitId;
      await db.privateJournalEntries.update(entry.id,await Dexie.waitFor(encryptJson(key,payload)));
    }
    await db.privateHabitLogs.where('habitId').equals(id).delete();
    await db.privateHabits.delete(id);
  });
}

export async function archivePrivateHabit(key: CryptoKey, id: string): Promise<void> {
  await db.transaction('rw', db.privateHabits, async () => {
    const row = await db.privateHabits.get(id);
    if (!row || row.archived) return;
    if (timerState(row) !== 'idle') throw new Error('Arrête ou annule le chronomètre avant d’archiver cette habitude.');
    const payload = await Dexie.waitFor(decryptJson<PrivateHabitPayload>(key, row));
    payload.archivedFrom = dayKey(new Date());
    await db.privateHabits.update(id, { archived: true, ...await Dexie.waitFor(encryptJson(key, payload)) });
  });
}

export async function unarchivePrivateHabit(key: CryptoKey, id: string): Promise<void> {
  await db.transaction('rw', db.privateHabits, async () => {
    const row = await db.privateHabits.get(id);
    if (!row || !row.archived) return;
    const payload = await Dexie.waitFor(decryptJson<PrivateHabitPayload>(key, row));
    const today = dayKey(new Date());
    if (payload.archivedFrom && payload.archivedFrom < today) payload.archivePeriods = addPause(payload.archivePeriods, payload.archivedFrom, today);
    delete payload.archivedFrom;
    await db.privateHabits.update(id, { archived: false, ...await Dexie.waitFor(encryptJson(key, payload)) });
  });
}

/** Pause d'une habitude privée ; mêmes règles que `pauseHabit` et `resumeHabit`. Le rappel
 *  en clair se tait pendant ce temps, et revient à la prochaine ouverture de la section. */
async function changePrivatePauses(key: CryptoKey, id: string, change: (pauses: Pause[] | undefined) => Pause[]): Promise<void> {
  await db.transaction('rw', db.privateHabits, async () => {
    const row = await db.privateHabits.get(id);
    if (!row) return;
    const payload = await Dexie.waitFor(decryptJson<PrivateHabitPayload>(key, row));
    payload.pauses = change(payload.pauses);
    await db.privateHabits.update(id, { ...await Dexie.waitFor(encryptJson(key, payload)), reminder: clearReminder(payload) });
  });
}

export async function pausePrivateHabit(key: CryptoKey, id: string, days: number | null): Promise<void> {
  const today = new Date();
  const from = dayKey(today);
  const until = days === null ? undefined : dayKey(addDays(today, days));
  await changePrivatePauses(key, id, (p) => addPause(removePause(p, from), from, until));
}

export async function resumePrivateHabit(key: CryptoKey, id: string): Promise<void> {
  await changePrivatePauses(key, id, (p) => removePause(p, dayKey(new Date())));
}

/** L'état du chronomètre est en clair (cf. types.ts) : pas besoin de la clé pour
 *  démarrer / mettre en pause / reprendre / annuler, seulement pour l'arrêter
 *  (cf. usePrivateHabitLogs.ts, qui écrit la valeur cumulée chiffrée). */
export async function startPrivateTimer(habitId: string): Promise<void> {
  await beginSession(habitId,true,false);
}

/** Pendant privé de `pauseTimer` — même encodage des trois états. */
export async function pausePrivateTimer(key: CryptoKey, habitId: string): Promise<void> {
  await db.transaction('rw', db.privateHabits, async () => {
    const row = await db.privateHabits.get(habitId);
    if (!row?.activeTimerStartedAt) return;
    const payload = await Dexie.waitFor(decryptJson<PrivateHabitPayload>(key, row));
    if (!validSessionBank({ ...row, timerDays: payload.timerDays })) throw new SessionDatesUnavailable();
    const now = new Date();
    payload.timerDays = sessionDays({ ...row, timerDays: payload.timerDays }, now);
    await db.privateHabits.update(habitId, {
      ...await Dexie.waitFor(encryptJson(key, payload)),
      activeTimerStartedAt: null,
      timerAccumulatedMs: timerElapsedMs(row, now),
    });
  });
}

export async function resumePrivateTimer(habitId: string): Promise<void> {
  await beginSession(habitId,true,true);
}

export async function cancelPrivateTimer(key: CryptoKey, habitId: string): Promise<void> {
  await db.transaction('rw', db.privateHabits, async () => {
    const row = await db.privateHabits.get(habitId);
    if (!row || timerState(row) === 'idle') return;
    const payload = await Dexie.waitFor(decryptJson<PrivateHabitPayload>(key, row));
    delete payload.timerDays;
    const encrypted = await Dexie.waitFor(encryptJson(key, payload));
    await db.privateHabits.update(habitId, h => {
      Object.assign(h, encrypted);
      h.activeTimerStartedAt = null;
      delete h.timerAccumulatedMs;
    });
  });
}
