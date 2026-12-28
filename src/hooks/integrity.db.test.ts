import 'fake-indexeddb/auto';
import { beforeEach, expect, it, vi } from 'vitest';
import { db } from '../db/db.ts';
import type { Habit, VaultMeta } from '../db/types.ts';
import { buildBackup } from '../lib/backup.ts';
import { buildPrivateVaultBackup } from '../lib/privateBackup.ts';
import { createVerifier, decryptJson, deriveKey, encryptJson, generateSalt, saltToBase64 } from '../lib/vaultCrypto.ts';
import { importBackup, previewBackup } from './useBackup.ts';
import { importPrivateBackup } from './usePrivateBackup.ts';
import { addJournalEntry, deleteJournalEntry, restoreJournalEntry } from './usePrivateJournal.ts';
import { archivePrivateHabit, createPrivateHabit, deletePrivateHabit, unarchivePrivateHabit, pausePrivateTimer, startPrivateTimer } from './usePrivateHabits.ts';
import { stopPrivateTimer } from './usePrivateHabitLogs.ts';
import { archiveHabit, startTimer, cancelTimer } from './useHabits.ts';
import { createChallenge } from './useChallenges.ts';
import { awardForHabit, awardGlobal } from './useBadges.ts';
import { addQuantityValue } from './useHabitLogs.ts';
import { dayKey } from '../lib/frequency.ts';

const date = dayKey(new Date());
const habit: Habit = { id:'h', name:'Lire', icon:'book', color:'#1B3DF2', createdAt: date+'T00:00:00', archived:false, frequency:{type:'DAILY'}, tracking:{type:'BOOLEAN'}, activeTimerStartedAt:null };
const draft = { name:'Privé', icon:'book', color:'#1B3DF2', frequency:{type:'DAILY'} as const, tracking:{type:'BOOLEAN'} as const };
const file = (data: unknown) => new File([JSON.stringify(data)], 'test.json');
async function vault(password: string) {
  const salt = generateSalt();
  const key = await deriveKey(password, salt);
  const meta: VaultMeta = { id:'default', salt:saltToBase64(salt), verifier:await createVerifier(key) };
  return { key, meta };
}
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
});

it('refuse une sauvegarde publique orpheline avant aperçu ou écriture', async () => {
  await db.habits.add(habit);
  const invalid = buildBackup([], [{id:'l',habitId:'missing',date,createdAt:date}], [], [], [], [], [], []);
  await expect(previewBackup(file(invalid))).rejects.toThrow('absent');
  await expect(importBackup(file(invalid))).rejects.toThrow('absent');
  expect(await db.habits.toArray()).toEqual([habit]);
  expect(await db.snapshots.count()).toBe(0);
});

it('une note restaurée après suppression de son habitude reste indépendante et chiffrée', async () => {
  const {key,meta} = await vault('secret-test');
  await db.vault.add(meta);
  const id = await createPrivateHabit(key, draft);
  await addJournalEntry(key, 'Texte indépendant', id);
  const row = (await db.privateJournalEntries.toArray())[0]!;
  const removed = (await deleteJournalEntry(key,row.id))!;
  expect(JSON.stringify(removed)).not.toContain('Texte indépendant');
  await deletePrivateHabit(key,id);
  await restoreJournalEntry(removed);
  const restored = (await db.privateJournalEntries.get(row.id))!;
  expect(await decryptJson(key, restored)).toEqual({text:'Texte indépendant'});
  await expect(addJournalEntry(key,'Nouvelle',id)).rejects.toThrow('supprimée');
  await expect(restoreJournalEntry(removed)).rejects.toThrow();
  expect(await db.privateJournalEntries.count()).toBe(1);
});

it('refuse la restauration d’une note depuis un coffre remplacé', async () => {
  const a = await vault('ancien');
  await db.vault.add(a.meta);
  await addJournalEntry(a.key,'Ancienne note');
  const token = (await deleteJournalEntry(a.key,(await db.privateJournalEntries.toArray())[0]!.id))!;
  const b = await vault('nouveau');
  await db.vault.put(b.meta);
  await expect(restoreJournalEntry(token)).rejects.toThrow('coffre a changé');
  await expect(addJournalEntry(a.key,'Note tardive')).rejects.toThrow('coffre a changé');
  await expect(createPrivateHabit(a.key,draft)).rejects.toThrow('coffre a changé');
  expect(await db.privateJournalEntries.count()).toBe(0);
});

it('import privé : mauvais mot de passe ou bloc altéré laisse le coffre intact', async () => {
  const local = await vault('local');
  await db.vault.add(local.meta);
  await addJournalEntry(local.key,'Ne pas perdre');
  const before = await db.privateJournalEntries.toArray();
  const incoming = await vault('source');
  const row = { id:'e',createdAt:new Date().toISOString(),...await encryptJson(incoming.key,{text:'Note source'}) };
  const backup = buildPrivateVaultBackup(incoming.meta, [], [], [row]);
  await expect(importPrivateBackup(file(backup),'erroné')).rejects.toThrow('incorrect');
  const corrupt = {...backup,privateJournalEntries:[{...row,cipher:'AAAA'}]};
  await expect(importPrivateBackup(file(corrupt),'source')).rejects.toThrow('illisibles');
  expect(await db.vault.get('default')).toEqual(local.meta);
  expect(await db.privateJournalEntries.toArray()).toEqual(before);
  await importPrivateBackup(file(backup),'source');
  expect(await db.vault.get('default')).toEqual(incoming.meta);
  expect(await db.privateJournalEntries.toArray()).toEqual([row]);
});

it('importe une ancienne note orpheline sans perdre le texte ni rétablir le lien', async () => {
  const source = await vault('source');
  const row = {id:'e',createdAt:new Date().toISOString(),...await encryptJson(source.key,{text:'Note historique',habitId:'missing'})};
  await importPrivateBackup(file(buildPrivateVaultBackup(source.meta,[],[],[row])),'source');
  expect(await decryptJson(source.key,(await db.privateJournalEntries.get('e'))!)).toEqual({text:'Note historique'});
});

it('restaure la banque journaliere chiffree d’un chrono et refuse un total altere', async () => {
  const {key,meta} = await vault('secret-test');
  await db.vault.add(meta);
  const id = await createPrivateHabit(key, {...draft, tracking:{type:'QUANTITY',unit:'min',target:10,inputMode:'timer'}});
  vi.useFakeTimers({toFake:['Date']});
  try {
    vi.setSystemTime(new Date(2026,7,12,23,58));
    await startPrivateTimer(id);
    vi.setSystemTime(new Date(2026,7,13,0,1));
    await pausePrivateTimer(key,id);
    const row = (await db.privateHabits.get(id))!;
    const backup = buildPrivateVaultBackup(meta,[row],[],[]);
    expect(backup.privateHabits[0]).not.toHaveProperty('timerDays');
    await expect(importPrivateBackup(file({...backup,privateHabits:[{...backup.privateHabits[0],timerAccumulatedMs:60000}]}),'secret-test')).rejects.toThrow('illisibles');
    expect(await db.privateHabits.get(id)).toEqual(row);
    await importPrivateBackup(file(backup),'secret-test');
    await stopPrivateTimer(key,id);
    const logs = await db.privateHabitLogs.where('habitId').equals(id).sortBy('date');
    expect(await Promise.all(logs.map(async log=>[log.date,(await decryptJson<{value:number}>(key,log)).value]))).toEqual([['2026-08-12',2],['2026-08-13',1]]);
  } finally {
    vi.useRealTimers();
  }
});

it('bloque le démarrage sur une habitude archivée ou supprimée et ne perd pas une session en cours', async () => {
  await db.habits.add({...habit,tracking:{type:'QUANTITY',unit:'min',target:20,inputMode:'timer'}});
  await startTimer('h');
  await expect(archiveHabit('h')).rejects.toThrow('chronomètre');
  expect((await db.habits.get('h'))?.activeTimerStartedAt).toBeTruthy();
  await cancelTimer('h');
  await archiveHabit('h');
  await expect(startTimer('h')).rejects.toThrow('archivée');
  await expect(startTimer('missing')).rejects.toThrow('introuvable');
});

it('refuse de restaurer un second chronomètre sans effacer les données existantes', async () => {
  const {key,meta} = await vault('secret');
  await db.vault.add(meta);
  const id = await createPrivateHabit(key,draft);
  await db.privateHabits.update(id,{activeTimerStartedAt:new Date().toISOString()});
  await db.habits.add(habit);
  const backup = buildBackup([{...habit,id:'incoming',activeTimerStartedAt:new Date().toISOString()}],[],[],[],[],[],[],[]);
  await expect(importBackup(file(backup))).rejects.toThrow('chronomètres');
  expect(await db.habits.toArray()).toEqual([habit]);
  expect((await db.privateHabits.get(id))?.activeTimerStartedAt).toBeTruthy();
  expect(await db.snapshots.count()).toBe(0);
});

it('archive et réactive le privé en conservant l’historique chiffré', async () => {
  const {key,meta} = await vault('secret');
  await db.vault.add(meta);
  const id = await createPrivateHabit(key,draft);
  await archivePrivateHabit(key,id);
  const row = (await db.privateHabits.get(id))!;
  expect(row.archived).toBe(true);
  expect(row).not.toHaveProperty('archivedFrom');
  expect(await decryptJson(key,row)).toMatchObject({archivedFrom:date});
  await unarchivePrivateHabit(key,id);
  const restored = (await db.privateHabits.get(id))!;
  expect(restored.archived).toBe(false);
  expect(await decryptJson(key,restored)).not.toHaveProperty('archivedFrom');
});

it('ne recrée pas un défi après suppression de son habitude et déduplique les attributions simultanées', async () => {
  await expect(createChallenge({habitId:'missing',month:date.slice(0,7),targetDays:3})).rejects.toThrow('supprimée');
  await db.habits.bulkAdd([habit,{...habit,id:'h2'},{...habit,id:'h3'}]);
  await db.habitLogs.add({id:'log',habitId:'h',date,createdAt:new Date().toISOString()});
  await Promise.all([awardForHabit('h'),awardForHabit('h'),awardGlobal(),awardGlobal()]);
  const rows = await db.earnedBadges.toArray();
  expect(rows.filter(r => r.badgeType === 'total_1')).toHaveLength(1);
  expect(rows.filter(r => r.badgeType === 'multi_habit')).toHaveLength(1);
});

it('un échec des badges ne transforme pas un cumul enregistré en échec de saisie', async () => {
  await db.habits.add({...habit,tracking:{type:'QUANTITY',unit:'pages',target:5,inputMode:'manual'}});
  const failure = vi.spyOn(db.earnedBadges,'bulkAdd').mockRejectedValueOnce(new Error('Stockage indisponible'));
  try {
    await expect(addQuantityValue('h',new Date(),5)).resolves.toBeUndefined();
    expect((await db.habitLogs.toArray())[0]?.value).toBe(5);
    expect(await db.earnedBadges.count()).toBe(0);
  } finally { failure.mockRestore(); }
  await awardForHabit('h');
  expect(await db.earnedBadges.count()).toBeGreaterThan(0);
});
