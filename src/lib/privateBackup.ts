import { duplicateDays, validDay } from './tasks.ts';
import type {
  VaultMeta,
  EncryptedPayload,
  StoredPrivateHabit,
  StoredPrivateHabitLog,
  StoredPrivateJournalEntry,
} from '../db/types.ts';

/**
 * PHASE 4 — sauvegarde/restauration du coffre privé. Miroir de `src/lib/backup.ts`
 * mais TOUJOURS chiffré : jamais de déchiffrement pendant build/parse, seulement
 * une validation structurelle (id/iv/cipher + métadonnées en clair propres à
 * chaque table). Marqueur `app` différent de l'export public (`'habit-tracker'`)
 * pour empêcher toute confusion à l'import.
 */

export interface PrivateBackupFile {
  app: 'habit-tracker-private';
  version: 1;
  exportedAt: string;
  vault: VaultMeta;
  privateHabits: StoredPrivateHabit[];
  privateHabitLogs: StoredPrivateHabitLog[];
  privateJournalEntries: StoredPrivateJournalEntry[];
}

/** L'heure d'un rappel n'est en clair que sur l'appareil : un fichier circule. Elle
 *  se retrouve au premier déverrouillage (cf. `syncClearReminders`). */
function withoutClearReminder(habit: StoredPrivateHabit): StoredPrivateHabit {
  const { id, createdAt, archived, activeTimerStartedAt, timerAccumulatedMs, iv, cipher } = habit;
  return { id, createdAt, archived, activeTimerStartedAt, ...(timerAccumulatedMs !== undefined ? { timerAccumulatedMs } : {}), iv, cipher };
}
const cleanLog = ({ id, habitId, date, iv, cipher }: StoredPrivateHabitLog): StoredPrivateHabitLog => ({ id, habitId, date, iv, cipher });
const cleanEntry = ({ id, createdAt, iv, cipher }: StoredPrivateJournalEntry): StoredPrivateJournalEntry => ({ id, createdAt, iv, cipher });
const cleanVault = ({ id, salt, verifier: { iv, cipher } }: VaultMeta): VaultMeta => ({ id, salt, verifier: { iv, cipher } });

export function buildPrivateVaultBackup(
  vault: VaultMeta,
  privateHabits: StoredPrivateHabit[],
  privateHabitLogs: StoredPrivateHabitLog[],
  privateJournalEntries: StoredPrivateJournalEntry[],
): PrivateBackupFile {
  return {
    app: 'habit-tracker-private',
    version: 1,
    exportedAt: new Date().toISOString(),
    vault: cleanVault(vault),
    privateHabits: privateHabits.map(withoutClearReminder),
    privateHabitLogs: privateHabitLogs.map(cleanLog),
    privateJournalEntries: privateJournalEntries.map(cleanEntry),
  };
}

export type ParsePrivateResult = { ok: true; data: PrivateBackupFile } | { ok: false; error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isEncrypted(v: unknown): v is EncryptedPayload {
  return isRecord(v) && typeof v.iv === 'string' && typeof v.cipher === 'string';
}

function isValidVault(v: unknown): v is VaultMeta {
  return isRecord(v) && v.id === 'default' && typeof v.salt === 'string' && isEncrypted(v.verifier);
}

function isValidPrivateHabit(h: unknown): h is StoredPrivateHabit {
  return (
    isRecord(h) &&
    typeof h.id === 'string' &&
    typeof h.createdAt === 'string' && Number.isFinite(Date.parse(h.createdAt)) &&
    typeof h.archived === 'boolean' &&
    (h.activeTimerStartedAt === null || (typeof h.activeTimerStartedAt === 'string' && Number.isFinite(Date.parse(h.activeTimerStartedAt)))) &&
    (h.timerAccumulatedMs === undefined || (typeof h.timerAccumulatedMs === 'number' && Number.isSafeInteger(h.timerAccumulatedMs) && h.timerAccumulatedMs >= 0)) &&
    isEncrypted(h)
  );
}

function isValidPrivateLog(l: unknown): l is StoredPrivateHabitLog {
  return (
    isRecord(l) && typeof l.id === 'string' && typeof l.habitId === 'string' && validDay(l.date) && isEncrypted(l)
  );
}

function isValidJournalEntry(e: unknown): e is StoredPrivateJournalEntry {
  return isRecord(e) && typeof e.id === 'string' && typeof e.createdAt === 'string' && isEncrypted(e);
}

/** Valide la structure d'un fichier importé. Ne déchiffre RIEN — seulement la
 *  forme des enregistrements (toujours chiffrés, jamais de contenu en clair
 *  accepté même si un enregistrement le proposait). */
export function parsePrivateVaultBackup(raw: unknown): ParsePrivateResult {
  if (!isRecord(raw)) return { ok: false, error: 'Fichier invalide.' };
  if (raw.app !== 'habit-tracker-private') {
    return { ok: false, error: 'Ce fichier ne provient pas de cette section.' };
  }
  if (!isValidVault(raw.vault)) return { ok: false, error: 'Coffre invalide dans ce fichier.' };

  const { privateHabits, privateHabitLogs, privateJournalEntries } = raw;
  if (!Array.isArray(privateHabits) || !Array.isArray(privateHabitLogs) || !Array.isArray(privateJournalEntries)) {
    return { ok: false, error: 'Structure de fichier invalide.' };
  }
  if (!privateHabits.every(isValidPrivateHabit)) {
    return { ok: false, error: 'Une ou plusieurs habitudes sont invalides.' };
  }
  if (!privateHabitLogs.every(isValidPrivateLog)) {
    return { ok: false, error: 'Un ou plusieurs check-ins sont invalides.' };
  }
  if (duplicateDays(privateHabitLogs)) return { ok: false, error: 'Journaux en double. Import annulé.' };
  if (!privateJournalEntries.every(isValidJournalEntry)) {
    return { ok: false, error: 'Une ou plusieurs entrées de journal sont invalides.' };
  }
  if ([privateHabits, privateHabitLogs, privateJournalEntries].some(rows => new Set(rows.map(r => r.id)).size !== rows.length)) {
    return { ok: false, error: 'Identifiants en double. Import annulé.' };
  }
  const ids = new Set(privateHabits.map(h => h.id));
  if (privateHabitLogs.some(l => !ids.has(l.habitId))) return { ok: false, error: 'Des suivis ont perdu leur habitude. Import annulé.' };

  return {
    ok: true,
    data: {
      app: 'habit-tracker-private',
      version: 1,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
      vault: cleanVault(raw.vault),
      privateHabits: privateHabits.map(withoutClearReminder),
      privateHabitLogs: privateHabitLogs.map(cleanLog),
      privateJournalEntries: privateJournalEntries.map(cleanEntry),
    },
  };
}
