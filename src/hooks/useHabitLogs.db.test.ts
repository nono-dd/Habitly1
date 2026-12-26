/**
 * Couche d'ÉCRITURE des check-ins, contre une vraie base Dexie.
 *
 * `fake-indexeddb/auto` installe une implémentation d'IndexedDB en mémoire : il
 * doit être importé AVANT `db.ts`, qui construit son instance Dexie au moment de
 * l'import. C'est la seule raison de l'ordre inhabituel des imports ci-dessous.
 *
 * Ce que ces tests couvrent et que les tests purs ne pouvaient pas : les
 * invariants tenus par la TRANSACTION elle-même — le miroir `value` /
 * `checkedItems`, la cible figée au premier check-in du jour, et les gardes qui
 * refusent une écriture incohérente. Ils vivent dans un fichier séparé de
 * `useHabitLogs.test.ts`, qui reste volontairement sans base.
 */
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Habit } from '../db/types.ts';
import { db } from '../db/db.ts';
import { isDayComplete } from '../lib/tracking.ts';
import { addQuantityValue, setNote, toggleCheckin, toggleChecklistItem } from './useHabitLogs.ts';

const JOUR = new Date(2026, 7, 12); // mercredi 12 août 2026
const CLE = '2026-08-12';

const habitude = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Routine sport',
  icon: 'dumbbell',
  color: '#E0709A',
  frequency: { type: 'DAILY' },
  tracking: {
    type: 'CHECKLIST',
    items: [
      { id: 'i1', label: 'Échauffement' },
      { id: 'i2', label: 'Cardio' },
      { id: 'i3', label: 'Étirements' },
    ],
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  archived: false,
  activeTimerStartedAt: null,
  ...over,
});

/** Le log du jour, ou `undefined` s'il n'a pas encore été créé. */
async function logDuJour() {
  return db.habitLogs.where('[habitId+date]').equals(['h1', CLE]).first();
}

beforeEach(async () => {
  // Base repartie de zéro entre deux tests : les écritures sont cumulatives, un
  // reliquat fausserait le test suivant sans qu'on le voie.
  await Promise.all([db.habits.clear(), db.habitLogs.clear(), db.earnedBadges.clear()]);
});

describe('toggleChecklistItem', () => {
  it('crée le check-in au premier clic, avec la cible figée et le miroir de `value`', async () => {
    await db.habits.add(habitude());
    await toggleChecklistItem('h1', JOUR, 'i2');

    const log = await logDuJour();
    expect(log?.checkedItems).toEqual(['i2']);
    // `value` doit refléter le nombre d'étapes cochées : c'est lui que lisent
    // heatmap, stats, anneaux et badges, qui ignorent tout des checklists.
    expect(log?.value).toBe(1);
    expect(log?.target).toBe(3);
  });

  it('décoche sans supprimer le log, et sans perdre la note du jour', async () => {
    await db.habits.add(habitude());
    await toggleChecklistItem('h1', JOUR, 'i1');
    const cree = await logDuJour();
    await db.habitLogs.update(cree!.id, { note: 'à garder' });

    await toggleChecklistItem('h1', JOUR, 'i1');

    const log = await logDuJour();
    expect(log, 'le log reste, à 0/3 comme une habitude chiffrée non atteinte').toBeDefined();
    expect(log?.checkedItems).toEqual([]);
    expect(log?.value).toBe(0);
    expect(log?.note).toBe('à garder');
  });

  it('ne redéfinit JAMAIS la cible aux clics suivants', async () => {
    await db.habits.add(habitude());
    await toggleChecklistItem('h1', JOUR, 'i1');

    // L'habitude gagne une 4e étape entre deux clics de la même journée.
    const avecQuatre = habitude();
    await db.habits.update('h1', {
      tracking: {
        type: 'CHECKLIST',
        items: [
          ...(avecQuatre.tracking as { type: 'CHECKLIST'; items: { id: string; label: string }[] }).items,
          { id: 'i4', label: 'Gainage' },
        ],
      },
    });
    await toggleChecklistItem('h1', JOUR, 'i2');

    // La règle du jour reste celle du premier check-in : 3, pas 4.
    expect((await logDuJour())?.target).toBe(3);
  });

  it('refuse une étape qui n’existe plus sur l’habitude', async () => {
    await db.habits.add(habitude());
    await toggleChecklistItem('h1', JOUR, 'etape-supprimee');

    expect(await logDuJour(), 'aucun log créé pour une étape fantôme').toBeUndefined();
  });

  it('ne fait rien sur une habitude qui n’est pas une checklist', async () => {
    await db.habits.add(habitude({ tracking: { type: 'BOOLEAN' } }));
    await toggleChecklistItem('h1', JOUR, 'i1');

    expect(await logDuJour()).toBeUndefined();
  });

  it('cocher toutes les étapes mène à un jour complet (value atteint target)', async () => {
    await db.habits.add(habitude());
    for (const id of ['i1', 'i2', 'i3']) await toggleChecklistItem('h1', JOUR, id);

    const log = await logDuJour();
    expect(log?.value).toBe(3);
    expect(log!.value! >= log!.target!).toBe(true);
  });
});

describe('addQuantityValue — cible figée', () => {
  const eau = () =>
    habitude({ tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } });

  it('estampille la cible à la création du log', async () => {
    await db.habits.add(eau());
    await addQuantityValue('h1', JOUR, 0.5);

    const log = await logDuJour();
    expect(log?.value).toBe(0.5);
    expect(log?.target).toBe(2);
  });

  it('cumule la valeur mais garde la cible du PREMIER apport', async () => {
    await db.habits.add(eau());
    await addQuantityValue('h1', JOUR, 0.5);
    // L'objectif est relevé en cours de journée.
    await db.habits.update('h1', {
      tracking: { type: 'QUANTITY', unit: 'L', target: 3, inputMode: 'manual' },
    });
    await addQuantityValue('h1', JOUR, 1);

    const log = await logDuJour();
    expect(log?.value, 'les saisies se cumulent').toBe(1.5);
    expect(log?.target, 'la règle du jour ne se réécrit pas').toBe(2);
  });
});

describe('setNote sans check-in ce jour-là', () => {
  it('habitude à étapes : la note est gardée, le jour reste à zéro', async () => {
    await db.habits.add(habitude());
    await setNote('h1', JOUR, 'Trop fatigué');
    expect(await logDuJour()).toMatchObject({ value: 0, target: 3, note: 'Trop fatigué' });

    await toggleChecklistItem('h1', JOUR, 'i1');
    expect(await logDuJour()).toMatchObject({ value: 1, target: 3, note: 'Trop fatigué' });
  });

  it('« fait / pas fait » : la note est gardée sans valider le jour, et suit la coche', async () => {
    const h = habitude({ tracking: { type: 'BOOLEAN' } });
    await db.habits.add(h);
    await setNote('h1', JOUR, 'Trop fatigué');
    expect(isDayComplete(h, await logDuJour())).toBe(false);

    await toggleCheckin('h1', JOUR);
    expect(isDayComplete(h, await logDuJour())).toBe(true);
    expect((await logDuJour())?.note).toBe('Trop fatigué');

    await toggleCheckin('h1', JOUR);
    expect(isDayComplete(h, await logDuJour())).toBe(false);
    expect((await logDuJour())?.note).toBe('Trop fatigué');

    await setNote('h1', JOUR, '');
    expect(await logDuJour()).toBeUndefined();
  });
});
