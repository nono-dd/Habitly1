import { db } from '../db/db.ts';
import { buildPrivateVaultBackup, parsePrivateVaultBackup } from '../lib/privateBackup.ts';
import { base64ToSalt, checkVerifier, decryptJson, deriveKey, encryptJson } from '../lib/vaultCrypto.ts';
import type { PrivateHabitPayload, PrivateJournalEntryPayload } from '../db/types.ts';
import { validSessionBank } from '../lib/session.ts';
import { isValidHabit, isValidLog } from '../lib/backup.ts';
import { timerState } from '../lib/tracking.ts';

/**
 * Export / import du coffre privé. Totalement séparé de `useBackup.ts` (export
 * public) — jamais fusionnés, pour qu'une sauvegarde publique n'expose jamais le
 * contenu privé. L'export reste chiffré ; l'import authentifie les blocs en mémoire
 * avec le mot de passe fourni, avant tout remplacement.
 */

export interface ImportPrivateSummary {
  privateHabits: number;
  privateHabitLogs: number;
  privateJournalEntries: number;
}

const LAST_KEY = 'habit-tracker:lastNotesExportAt';

/** Date du dernier export de cette section (ISO), ou null. */
export const getLastPrivateBackupAt = (): string | null => localStorage.getItem(LAST_KEY);

/** Télécharge un fichier JSON séparé (nom volontairement neutre, jamais
 *  "coffre"/"privé"/"secret") contenant le coffre et son contenu, toujours chiffrés. */
export async function exportPrivateBackup(): Promise<void> {
  const backup = await db.transaction('r', [db.vault, db.privateHabits, db.privateHabitLogs, db.privateJournalEntries], async () => {
    const vault = await db.vault.get('default');
    if (!vault) throw new Error('Aucun coffre à exporter.');
    return buildPrivateVaultBackup(vault, ...await Promise.all([
      db.privateHabits.toArray(), db.privateHabitLogs.toArray(), db.privateJournalEntries.toArray(),
    ]));
  });
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `notes-${backup.exportedAt.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  localStorage.setItem(LAST_KEY, backup.exportedAt);
}

/**
 * Importe une sauvegarde du coffre privé : REMPLACE `vault` et les 3 tables
 * privées. Le contenu reste chiffré avec le sel d'origine — il faut ressaisir le
 * mot de passe d'origine (pas un nouveau) pour le redéchiffrer après import.
 * La confirmation destructive est à la charge de l'appelant (UI).
 */
export async function importPrivateBackup(file: File, password: string): Promise<ImportPrivateSummary> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new Error('Fichier JSON invalide.');
  }

  const result = parsePrivateVaultBackup(json);
  if (!result.ok) throw new Error(result.error);
  const { vault, privateHabits, privateHabitLogs, privateJournalEntries } = result.data;

  // Vérifier le mot de passe ET chaque bloc avant de toucher au coffre en place.
  const key = await deriveKey(password, base64ToSalt(vault.salt));
  if (!await checkVerifier(key, vault.verifier)) throw new Error('Mot de passe de la sauvegarde incorrect ou fichier endommagé.');
  const ids = new Set(privateHabits.map(h => h.id));
  let entries;
  try {
    for (const row of privateHabits) {
      const payload = await decryptJson<PrivateHabitPayload>(key, row);
      if (!payload || !isValidHabit({ ...payload, ...row })) throw new Error('Habitude invalide');
      // Les anciens chronos sans détail sont conservés, mais une banque présente
      // doit correspondre au total et ne peut exister sans session ouverte.
      if (payload.timerDays !== undefined && (!validSessionBank({ ...row, timerDays: payload.timerDays }) || timerState(row) === 'idle')) throw new Error('Banque du chronomètre invalide');
    }
    for (const row of privateHabitLogs) {
      const payload = await decryptJson<object>(key, row);
      if (!payload || !isValidLog({ ...payload, ...row })) throw new Error('Suivi invalide');
    }
    entries = await Promise.all(privateJournalEntries.map(async row => {
      const payload = await decryptJson<PrivateJournalEntryPayload>(key, row);
      if (typeof payload.text !== 'string') throw new Error('Note invalide');
      if (!payload.habitId || ids.has(payload.habitId)) return row;
      // Ancienne note indépendante : garder le texte, retirer seulement le lien périmé.
      delete payload.habitId;
      return { ...row, ...await encryptJson(key, payload) };
    }));
  } catch {
    throw new Error('La sauvegarde contient des données illisibles. Le coffre actuel est conservé.');
  }

  await db.transaction(
    'rw',
    db.vault,
    db.privateHabits,
    db.privateHabitLogs,
    db.privateJournalEntries,
    db.habits,
    async () => {
      const incoming = privateHabits.filter(h => timerState(h) !== 'idle');
      if (incoming.some(h => h.archived) || incoming.length + await db.habits.filter(h => timerState(h) !== 'idle').count() > 1) {
        throw new Error('Des chronomètres ouverts sont incompatibles avec cette restauration. Arrête les sessions avant de réessayer.');
      }
      await Promise.all([
        db.vault.clear(),
        db.privateHabits.clear(),
        db.privateHabitLogs.clear(),
        db.privateJournalEntries.clear(),
      ]);
      await Promise.all([
        db.vault.add(vault),
        db.privateHabits.bulkAdd(privateHabits),
        db.privateHabitLogs.bulkAdd(privateHabitLogs),
        db.privateJournalEntries.bulkAdd(entries),
      ]);
    },
  );

  return {
    privateHabits: privateHabits.length,
    privateHabitLogs: privateHabitLogs.length,
    privateJournalEntries: privateJournalEntries.length,
  };
}
