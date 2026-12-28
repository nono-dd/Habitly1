/** Supprimer puis annuler doit rendre la base à l'identique, contre une vraie base Dexie. */
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db/db.ts';
import { addMilestone, deleteMilestone, reorderMilestone, restoreMilestone } from './useMilestones.ts';
import { addMeasurement, deleteMeasurement, restoreMeasurement, updateMeasurement } from './useMeasurements.ts';
import { addJournalEntry, deleteJournalEntry, restoreJournalEntry } from './usePrivateJournal.ts';
import { deriveKey, generateSalt } from '../lib/vaultCrypto.ts';

beforeEach(async () => {
  await Promise.all([db.milestones.clear(),db.measurements.clear(),db.privateJournalEntries.clear(),db.goals.clear()]);
  await db.goals.add({id:'g',title:'Test',description:'',category:'',priority:'medium',tracking:{type:'MILESTONES'},status:'active',startDate:'2026-08-01',targetDate:'2026-12-31',createdAt:'2026-08-01'});
});

const etapes = async () => (await db.milestones.where('goalId').equals('g').sortBy('order')).map((m) => m.title);

describe('étape supprimée puis remise', () => {
  it('retrouve sa place et son état', async () => {
    const ids = [await addMilestone('g', 'A'), await addMilestone('g', 'B'), await addMilestone('g', 'C')];
    await db.milestones.update(ids[1]!, { done: true });
    const avant = await db.milestones.toArray();
    const retiree = await deleteMilestone(ids[1]!);
    expect(await etapes()).toEqual(['A', 'C']);
    await restoreMilestone(retiree!);
    expect(await db.milestones.toArray()).toEqual(avant);
  });

  it('dont le rang a été repris entre-temps : l’ordre reste modifiable', async () => {
    await addMilestone('g', 'A');
    const b = await addMilestone('g', 'B');
    const retiree = await deleteMilestone(b);
    await addMilestone('g', 'C'); // prend le rang de B
    await restoreMilestone(retiree!);
    expect(await etapes()).toEqual(['A', 'B', 'C']);
    await reorderMilestone(b, 'down');
    expect(await etapes()).toEqual(['A', 'C', 'B']);
  });
});

describe('relevés', () => {
  it('se corrigent, et une note vidée disparaît', async () => {
    const id = await addMeasurement('g', new Date(2026, 7, 12), 0, 'faute');
    await updateMeasurement(id, { date: '2026-08-10', value: 78.5, note: '' });
    const releve = await db.measurements.get(id);
    expect(releve).toMatchObject({ goalId: 'g', date: '2026-08-10', value: 78.5 });
    expect('note' in releve!).toBe(false);
  });

  it('supprimé puis remis à l’identique', async () => {
    const id = await addMeasurement('g', new Date(2026, 7, 12), 80, 'départ');
    const avant = await db.measurements.toArray();
    const retire = await deleteMeasurement(id);
    expect(await db.measurements.count()).toBe(0);
    await restoreMeasurement(retire!);
    expect(await db.measurements.toArray()).toEqual(avant);
  });
});

it('une note privée supprimée revient telle quelle, toujours chiffrée', async () => {
  const key = await deriveKey('mot-de-passe-de-test', generateSalt());
  await addJournalEntry(key, 'XylophoneSecret');
  const [avant] = await db.privateJournalEntries.toArray();
  const retiree = await deleteJournalEntry(key, avant!.id);
  expect(await db.privateJournalEntries.count()).toBe(0);
  expect(JSON.stringify(retiree)).not.toContain('XylophoneSecret');
  await restoreJournalEntry(retiree!);
  expect(await db.privateJournalEntries.toArray()).toEqual([avant]);
});
