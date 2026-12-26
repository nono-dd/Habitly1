import { db } from '../db/db.ts';
import { buildPrivateVaultBackup, parsePrivateVaultBackup } from '../lib/privateBackup.ts';

/**
 * Export / import du coffre privé. Totalement séparé de `useBackup.ts` (export
 * public) — jamais fusionnés, pour qu'une sauvegarde publique n'expose jamais le
 * contenu privé. Le contenu exporté reste chiffré tel quel : cette couche ne
 * déchiffre jamais rien.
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
  const vault = await db.vault.get('default');
  if (!vault) throw new Error('Aucun coffre à exporter.');
  const [privateHabits, privateHabitLogs, privateJournalEntries] = await Promise.all([
    db.privateHabits.toArray(),
    db.privateHabitLogs.toArray(),
    db.privateJournalEntries.toArray(),
  ]);
  const backup = buildPrivateVaultBackup(vault, privateHabits, privateHabitLogs, privateJournalEntries);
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
export async function importPrivateBackup(file: File): Promise<ImportPrivateSummary> {
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    throw new Error('Fichier JSON invalide.');
  }

  const result = parsePrivateVaultBackup(json);
  if (!result.ok) throw new Error(result.error);
  const { vault, privateHabits, privateHabitLogs, privateJournalEntries } = result.data;

  await db.transaction(
    'rw',
    db.vault,
    db.privateHabits,
    db.privateHabitLogs,
    db.privateJournalEntries,
    async () => {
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
        db.privateJournalEntries.bulkAdd(privateJournalEntries),
      ]);
    },
  );

  return {
    privateHabits: privateHabits.length,
    privateHabitLogs: privateHabitLogs.length,
    privateJournalEntries: privateJournalEntries.length,
  };
}
