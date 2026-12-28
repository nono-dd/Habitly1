/**
 * Couche d'écriture de la SECTION PRIVÉE (chiffrée), contre une vraie base Dexie
 * et la vraie cryptographie Web Crypto — rien n'est simulé ici.
 *
 * Deux raisons de la tester à part du public :
 *
 * 1. **L'invariant de confidentialité.** Le contenu (nom, étapes, valeurs,
 *    notes) ne doit JAMAIS apparaître en clair sur la ligne stockée. C'est le
 *    genre de garantie qu'un refactor casse sans bruit — un champ déplacé hors
 *    du blob chiffré ne fait échouer aucun test de comportement.
 * 2. **Le miroir du code public.** Cible figée, banque de chronomètre, `value`
 *    reflétant les étapes cochées : les mêmes règles, mais réécrites sur un blob
 *    qu'il faut déchiffrer puis rechiffrer en entier à chaque écriture. Deux
 *    implémentations qui doivent rester d'accord.
 *
 * La dérivation PBKDF2 (300 000 itérations) est faite UNE fois pour tout le
 * fichier : la refaire par test multiplierait la durée par dix sans rien prouver
 * de plus.
 */
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import type { Habit, PrivateHabitLogPayload, PrivateHabitPayload } from '../db/types.ts';
import { db } from '../db/db.ts';
import { deriveKey, generateSalt, decryptJson } from '../lib/vaultCrypto.ts';
import { isDayComplete, timerState } from '../lib/tracking.ts';
import { addJournalEntry } from './usePrivateJournal.ts';
import type { HabitDraft } from './useHabits.ts';
import {
  createPrivateHabit,
  deletePrivateHabit,
  syncClearReminders,
  startPrivateTimer,
  pausePrivateTimer,
  resumePrivateTimer,
  cancelPrivateTimer,
  updatePrivateHabit,
} from './usePrivateHabits.ts';
import {
  togglePrivateChecklistItem,
  stopPrivateTimer,
  togglePrivateCheckin,
  addPrivateQuantityValue,
  setPrivateNote,
  setPrivateQuantityValue,
} from './usePrivateHabitLogs.ts';

const DEPART = new Date(2026, 7, 12, 9, 0, 0); // mercredi 12 août 2026, 9 h
const CLE_JOUR = '2026-08-12';

/** Libellés volontairement distinctifs : on les recherche ensuite dans la ligne
 *  stockée pour prouver qu'ils n'y figurent pas en clair. */
const NOM_SECRET = 'ZorglubSecretHabitude';
const ETAPE_SECRETE = 'XylophoneEtapeSecrete';

let key: CryptoKey;

const brouillon = (over: Partial<HabitDraft> = {}): HabitDraft => ({
  name: NOM_SECRET,
  icon: 'dumbbell',
  color: '#E0709A',
  frequency: { type: 'DAILY' },
  tracking: {
    type: 'CHECKLIST',
    items: [
      { id: 'i1', label: ETAPE_SECRETE },
      { id: 'i2', label: 'Cardio' },
    ],
  },
  ...over,
});

async function ligneLog(habitId: string) {
  return db.privateHabitLogs.where('[habitId+date]').equals([habitId, CLE_JOUR]).first();
}
async function chargeUtileLog(habitId: string) {
  const row = await ligneLog(habitId);
  return row ? decryptJson<PrivateHabitLogPayload>(key, row) : undefined;
}

beforeAll(async () => {
  key = await deriveKey('mot-de-passe-de-test', generateSalt());
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(DEPART);
  await Promise.all([db.privateHabits.clear(), db.privateHabitLogs.clear()]);
});
afterEach(() => vi.useRealTimers());

it('supprime une habitude privée et détache ses notes autonomes sans les exposer',async()=>{
  await db.privateJournalEntries.clear();
  const id=await createPrivateHabit(key,brouillon());
  await togglePrivateChecklistItem(key,id,DEPART,'i1',2);
  await addJournalEntry(key,'Note autonome',id);
  await deletePrivateHabit(key,id);
  expect(await db.privateHabits.get(id)).toBeUndefined();
  expect(await db.privateHabitLogs.where('habitId').equals(id).count()).toBe(0);
  const row=(await db.privateJournalEntries.toArray())[0]!;
  expect(JSON.stringify(row)).not.toContain('Note autonome');
  expect(await decryptJson(key,row)).toEqual({text:'Note autonome'});
});

describe('confidentialité — rien en clair sur la ligne stockée', () => {
  it('le nom et les étapes d’une habitude ne fuient pas hors du blob chiffré', async () => {
    const id = await createPrivateHabit(key, brouillon());

    const brut = JSON.stringify(await db.privateHabits.get(id));
    expect(brut).not.toContain(NOM_SECRET);
    expect(brut).not.toContain(ETAPE_SECRETE);
    // Et pourtant tout se relit avec la clé : le contenu est bien là, chiffré.
    const charge = await decryptJson<PrivateHabitPayload>(key, (await db.privateHabits.get(id))!);
    expect(charge.name).toBe(NOM_SECRET);
  });

  it('la note et les étapes cochées d’un check-in ne fuient pas non plus', async () => {
    const id = await createPrivateHabit(key, brouillon());
    await togglePrivateChecklistItem(key, id, DEPART, 'i1', 2);

    const brut = JSON.stringify(await ligneLog(id));
    // `habitId` et `date` restent en clair À DESSEIN (index `[habitId+date]`,
    // calcul des séries sans déchiffrer) — mais rien du contenu.
    expect(brut).toContain(CLE_JOUR);
    // Entre guillemets : deux lettres seules finissent par sortir du chiffré, au hasard.
    expect(brut).not.toMatch(/"i1\\?"/);
    expect(brut).not.toContain(ETAPE_SECRETE);
  });

  it('un rappel ne laisse en clair que son heure et son rythme', async () => {
    const lundi = { type: 'SPECIFIC_DAYS' as const, days: [1 as const] };
    const id = await createPrivateHabit(key, brouillon({ reminderTime: '21:00', frequency: lundi, category: 'Zorglub' }));
    const row = (await db.privateHabits.get(id))!;
    expect(row.reminder).toEqual({ time: '21:00', frequency: lundi });
    expect(Object.keys(row).sort()).toEqual(
      ['activeTimerStartedAt', 'archived', 'cipher', 'createdAt', 'id', 'iv', 'reminder'],
    );
    expect(JSON.stringify(row)).not.toMatch(/Zorglub/);
  });

  it('sans rappel, ni l’heure ni le rythme ne sont en clair', async () => {
    const id = await createPrivateHabit(key, brouillon());
    expect('reminder' in (await db.privateHabits.get(id))!).toBe(false);

    await updatePrivateHabit(key, id, { reminderTime: '08:00' });
    expect((await db.privateHabits.get(id))!.reminder?.time).toBe('08:00');
    await updatePrivateHabit(key, id, { name: 'Autre' }); // sans toucher au rappel
    expect((await db.privateHabits.get(id))!.reminder?.time).toBe('08:00');
    await updatePrivateHabit(key, id, { reminderTime: undefined });
    expect('reminder' in (await db.privateHabits.get(id))!).toBe(false);
  });

  it('un rappel d’avant, ou importé, se rétablit au déverrouillage', async () => {
    const id = await createPrivateHabit(key, brouillon({ reminderTime: '21:00' }));
    await db.privateHabits.update(id, { reminder: undefined });
    const row = (await db.privateHabits.get(id))!;
    const habit = { ...row, ...(await decryptJson<PrivateHabitPayload>(key, row)) } as Habit;

    await syncClearReminders([row], [habit]);
    expect((await db.privateHabits.get(id))!.reminder?.time).toBe('21:00');

    // Modifiée entre-temps : une lecture périmée ne doit pas ressusciter le rappel.
    await updatePrivateHabit(key, id, { reminderTime: undefined });
    await syncClearReminders([row], [habit]);
    expect('reminder' in (await db.privateHabits.get(id))!).toBe(false);
  });

  it('l’état du chronomètre reste en clair, comme documenté', async () => {
    // Choix assumé (cf. types.ts) : un chrono en cours ne révèle rien de
    // sensible en soi, et le rendre lisible évite de déchiffrer pour l'afficher.
    // Le verrouiller par un test empêche de le « corriger » par mégarde.
    const id = await createPrivateHabit(key, brouillon());
    await startPrivateTimer(id);

    const row = await db.privateHabits.get(id);
    expect(row!.activeTimerStartedAt).toBe(DEPART.toISOString());
  });
});

describe('togglePrivateChecklistItem', () => {
  it('écrit le miroir `value` et fige la cible, comme la version publique', async () => {
    const id = await createPrivateHabit(key, brouillon());
    await togglePrivateChecklistItem(key, id, DEPART, 'i1', 2);

    const charge = await chargeUtileLog(id);
    expect(charge?.checkedItems).toEqual(['i1']);
    expect(charge?.value).toBe(1);
    expect(charge?.target).toBe(2);
  });

  it('décoche sans supprimer la ligne, et sans perdre le reste de la charge utile', async () => {
    const id = await createPrivateHabit(key, brouillon());
    await togglePrivateChecklistItem(key, id, DEPART, 'i1', 2);
    await togglePrivateChecklistItem(key, id, DEPART, 'i1', 2);

    const charge = await chargeUtileLog(id);
    expect(await ligneLog(id)).toBeDefined();
    expect(charge?.checkedItems).toEqual([]);
    expect(charge?.value).toBe(0);
  });

  it('ne redéfinit pas la cible aux clics suivants, même si le nombre d’étapes change', async () => {
    const id = await createPrivateHabit(key, brouillon());
    await togglePrivateChecklistItem(key, id, DEPART, 'i1', 2);
    // L'appelant annonce désormais 3 étapes (une a été ajoutée à l'habitude).
    await togglePrivateChecklistItem(key, id, DEPART, 'i2', 3);

    const charge = await chargeUtileLog(id);
    expect(charge?.value).toBe(2);
    expect(charge?.target, 'la règle du jour reste celle du premier check-in').toBe(2);
  });
});

describe('chronomètre privé', () => {
  const chronoBrouillon = () =>
    brouillon({ tracking: { type: 'QUANTITY', unit: 'min', target: 10, inputMode: 'timer' } });

  const avancer = (s: number) => vi.setSystemTime(new Date(Date.now() + s * 1_000));

  it('pause puis reprise cumulent les segments, l’arrêt enregistre le total', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon());
    await startPrivateTimer(id);
    avancer(60);
    await pausePrivateTimer(key, id);
    avancer(3600); // temps de pause : ne compte pas
    await resumePrivateTimer(id);
    avancer(60);
    await stopPrivateTimer(key, id);

    const charge = await chargeUtileLog(id);
    expect(charge?.value, '1 min avant la pause + 1 min après').toBe(2);

    const row = await db.privateHabits.get(id);
    expect('timerAccumulatedMs' in row!, 'la clé est supprimée, pas mise à 0').toBe(false);
    expect(timerState(row!)).toBe('idle');
  });

  it('repartit les segments autour de minuit sans exposer la banque journaliere', async () => {
    vi.setSystemTime(new Date(2026, 7, 12, 23, 58));
    const id = await createPrivateHabit(key, chronoBrouillon());
    await startPrivateTimer(id);
    avancer(180);
    await pausePrivateTimer(key, id);
    const paused = (await db.privateHabits.get(id))!;
    expect(paused).not.toHaveProperty('timerDays');
    expect(await decryptJson(key, paused)).toHaveProperty('timerDays', { '2026-08-12': 120000, '2026-08-13': 60000 });
    avancer(3600);
    await resumePrivateTimer(id);
    avancer(120);
    await stopPrivateTimer(key, id);
    await stopPrivateTimer(key, id);
    const rows = await db.privateHabitLogs.where('habitId').equals(id).sortBy('date');
    expect(await Promise.all(rows.map(async r => [r.date, (await decryptJson<PrivateHabitLogPayload>(key, r)).value]))).toEqual([
      ['2026-08-12', 2], ['2026-08-13', 3],
    ]);
    const stopped = (await db.privateHabits.get(id))!;
    expect(await decryptJson(key, stopped)).not.toHaveProperty('timerDays');
  });

  it('refuse une ancienne banque sans dates et permet son annulation explicite', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon());
    await db.privateHabits.update(id, { activeTimerStartedAt: null, timerAccumulatedMs: 120000 });
    await expect(stopPrivateTimer(key, id)).rejects.toThrow();
    expect(await db.privateHabitLogs.count()).toBe(0);
    expect((await db.privateHabits.get(id))?.timerAccumulatedMs).toBe(120000);
    await startPrivateTimer(id);
    expect(timerState((await db.privateHabits.get(id))!)).toBe('paused');
    await cancelPrivateTimer(key, id);
    expect(timerState((await db.privateHabits.get(id))!)).toBe('idle');
    expect(await decryptJson(key, (await db.privateHabits.get(id))!)).not.toHaveProperty('timerDays');
  });

  it('une pause immédiate reste une pause (banque à 0, clé présente)', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon());
    await startPrivateTimer(id);
    await pausePrivateTimer(key, id);

    const row = await db.privateHabits.get(id);
    expect(row!.timerAccumulatedMs).toBe(0);
    expect(timerState(row!)).toBe('paused');
  });

  it('l’annulation jette la banque sans rien enregistrer', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon());
    await startPrivateTimer(id);
    avancer(300);
    await pausePrivateTimer(key, id);
    await cancelPrivateTimer(key, id);

    expect(await db.privateHabitLogs.count()).toBe(0);
    expect(timerState((await db.privateHabits.get(id))!)).toBe('idle');
  });

  it('arrêter un chrono jamais démarré n’écrit rien', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon());
    await stopPrivateTimer(key, id);

    expect(await db.privateHabitLogs.count()).toBe(0);
  });

  it('oublié app fermée, n’enregistre que l’objectif (comme côté public)', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon()); // objectif : 10 min
    await startPrivateTimer(id);
    avancer(8 * 3600);
    await stopPrivateTimer(key, id);

    expect((await chargeUtileLog(id))?.value).toBe(10);
  });
});

describe('robustesse cryptographique', () => {
  it('une mauvaise clé ne déchiffre pas — jamais de résultat silencieusement faux', async () => {
    const id = await createPrivateHabit(key, brouillon());
    const autreCle = await deriveKey('mauvais-mot-de-passe', generateSalt());

    // AES-GCM authentifie : la mauvaise clé lève, elle ne rend pas du charabia.
    await expect(
      decryptJson<PrivateHabitPayload>(autreCle, (await db.privateHabits.get(id))!),
    ).rejects.toThrow();
  });

  it('un blob altéré est rejeté (intégrité, pas seulement confidentialité)', async () => {
    const id = await createPrivateHabit(key, brouillon());
    const row = await db.privateHabits.get(id);
    // Un octet retourné dans le texte chiffré doit suffire à faire échouer
    // l'authentification, sinon une base modifiée passerait pour authentique.
    const altere = { ...row!, cipher: `${row!.cipher.slice(0, -4)}AAAA` };

    await expect(decryptJson<PrivateHabitPayload>(key, altere)).rejects.toThrow();
  });
});

describe('écritures simultanées — une seule ligne par jour', () => {
  it('deux taps simultanés ne créent jamais deux check-ins', async () => {
    const id = await createPrivateHabit(key, brouillon({ tracking: { type: 'BOOLEAN' } }));
    await Promise.all([
      togglePrivateCheckin(key, id, DEPART),
      togglePrivateCheckin(key, id, DEPART),
    ]);
    // Comme côté public : le second tap annule le premier.
    expect(await db.privateHabitLogs.count()).toBe(0);

    await togglePrivateCheckin(key, id, DEPART);
    expect(await db.privateHabitLogs.count()).toBe(1);
  });

  it('décocher efface aussi les doublons laissés par l’ancien défaut', async () => {
    const id = await createPrivateHabit(key, brouillon({ tracking: { type: 'BOOLEAN' } }));
    await togglePrivateCheckin(key, id, DEPART);
    await db.privateHabitLogs.add({ ...(await ligneLog(id))!, id: 'doublon' });

    await togglePrivateCheckin(key, id, DEPART);
    expect(await db.privateHabitLogs.count()).toBe(0);
  });

  it('deux ajouts simultanés se cumulent sur la même ligne', async () => {
    const id = await createPrivateHabit(
      key,
      brouillon({ tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } }),
    );
    await Promise.all([
      addPrivateQuantityValue(key, id, DEPART, 1),
      addPrivateQuantityValue(key, id, DEPART, 0.5),
    ]);
    expect(await db.privateHabitLogs.count()).toBe(1);
    expect((await chargeUtileLog(id))?.value).toBe(1.5);
  });
});

describe('modifier une habitude privée ne réécrit pas son passé', () => {
  const eau = (target: number): PrivateHabitPayload['tracking'] => ({
    type: 'QUANTITY',
    unit: 'L',
    target,
    inputMode: 'manual',
  });

  it('AT-05: a private partial result stays partial after switching to boolean', async () => {
    const id = await createPrivateHabit(key, brouillon({ tracking: eau(20) }));
    await addPrivateQuantityValue(key, id, DEPART, 5);
    await updatePrivateHabit(key, id, { tracking: { type: 'BOOLEAN' } });
    const row = (await db.privateHabits.get(id))!;
    const h = await decryptJson<PrivateHabitPayload>(key, row);
    const charge = (await chargeUtileLog(id))!;
    expect(charge).toMatchObject({ value: 5, target: 20 });
    expect(isDayComplete(h as Habit, { id: 'l', habitId: id, date: CLE_JOUR, ...charge })).toBe(false);
    expect(Object.keys((await ligneLog(id))!).sort()).toEqual(['cipher', 'date', 'habitId', 'id', 'iv']);
  });

  it('une quantité fige l’objectif du jour, que les ajouts suivants ne changent pas', async () => {
    const id = await createPrivateHabit(key, brouillon({ tracking: eau(2) }));
    await addPrivateQuantityValue(key, id, DEPART, 1);
    expect((await chargeUtileLog(id))?.target).toBe(2);

    await updatePrivateHabit(key, id, { tracking: eau(3) });
    await addPrivateQuantityValue(key, id, DEPART, 1);
    expect(await chargeUtileLog(id)).toMatchObject({ value: 2, target: 2 });
  });

  it('oui/non → quantité : le jour validé le reste, et tout demeure chiffré', async () => {
    const id = await createPrivateHabit(key, brouillon({ tracking: { type: 'BOOLEAN' } }));
    await togglePrivateCheckin(key, id, DEPART);
    await updatePrivateHabit(key, id, { tracking: eau(2) });

    const charge = await chargeUtileLog(id);
    const log = { id: 'l', habitId: id, date: CLE_JOUR, ...charge! };
    const habit = await decryptJson<PrivateHabitPayload>(key, (await db.privateHabits.get(id))!);
    expect(isDayComplete(habit as Habit, log)).toBe(true);
    expect(Object.keys((await ligneLog(id))!).sort()).toEqual(['cipher', 'date', 'habitId', 'id', 'iv']);
  });

  it('un changement de fréquence garde l’ancienne en mémoire, chiffrée', async () => {
    const id = await createPrivateHabit(key, brouillon());
    vi.setSystemTime(new Date(2026, 7, 20, 9));
    await updatePrivateHabit(key, id, { frequency: { type: 'SPECIFIC_DAYS', days: [1] } });

    const row = (await db.privateHabits.get(id))!;
    expect('frequencyHistory' in row).toBe(false);
    const charge = await decryptJson<PrivateHabitPayload>(key, row);
    expect(charge.frequencyHistory).toEqual([{ frequency: { type: 'DAILY' }, until: '2026-08-20' }]);
  });
});

describe('corriger le total d’un jour privé', () => {
  const eau = { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } as const;

  it('remplace le cumul, garde note et cible, et reste chiffré', async () => {
    const id = await createPrivateHabit(key, brouillon({ tracking: eau }));
    await addPrivateQuantityValue(key, id, DEPART, 30, NOM_SECRET);
    await setPrivateQuantityValue(key, id, DEPART, 3);

    expect(await chargeUtileLog(id)).toMatchObject({ value: 3, target: 2, note: NOM_SECRET });
    expect(JSON.stringify(await ligneLog(id))).not.toContain(NOM_SECRET);
  });

  it('ramené à zéro, le check-in disparaît', async () => {
    const id = await createPrivateHabit(key, brouillon({ tracking: eau }));
    await addPrivateQuantityValue(key, id, DEPART, 1);
    await setPrivateQuantityValue(key, id, DEPART, 0);
    expect(await db.privateHabitLogs.count()).toBe(0);
  });
});

it('une note privée sans saisie ce jour-là est gardée, chiffrée, sans valider le jour', async () => {
  const id = await createPrivateHabit(key, brouillon());
  await setPrivateNote(key, id, DEPART, NOM_SECRET);
  expect(await chargeUtileLog(id)).toMatchObject({ value: 0, target: 2, note: NOM_SECRET });
  expect(JSON.stringify(await ligneLog(id))).not.toContain(NOM_SECRET);
});
