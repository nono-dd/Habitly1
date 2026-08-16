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
import type { PrivateHabitLogPayload, PrivateHabitPayload } from '../db/types.ts';
import { db } from '../db/db.ts';
import { deriveKey, generateSalt, decryptJson } from '../lib/vaultCrypto.ts';
import { timerState } from '../lib/tracking.ts';
import type { HabitDraft } from './useHabits.ts';
import {
  createPrivateHabit,
  startPrivateTimer,
  pausePrivateTimer,
  resumePrivateTimer,
  cancelPrivateTimer,
} from './usePrivateHabits.ts';
import { togglePrivateChecklistItem, stopPrivateTimer } from './usePrivateHabitLogs.ts';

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
    expect(brut).not.toContain('i1');
    expect(brut).not.toContain(ETAPE_SECRETE);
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
    await pausePrivateTimer(id);
    avancer(3600); // temps de pause : ne compte pas
    await resumePrivateTimer(id);
    avancer(60);
    await stopPrivateTimer(key, id, 'min');

    const charge = await chargeUtileLog(id);
    expect(charge?.value, '1 min avant la pause + 1 min après').toBe(2);

    const row = await db.privateHabits.get(id);
    expect('timerAccumulatedMs' in row!, 'la clé est supprimée, pas mise à 0').toBe(false);
    expect(timerState(row!)).toBe('idle');
  });

  it('une pause immédiate reste une pause (banque à 0, clé présente)', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon());
    await startPrivateTimer(id);
    await pausePrivateTimer(id);

    const row = await db.privateHabits.get(id);
    expect(row!.timerAccumulatedMs).toBe(0);
    expect(timerState(row!)).toBe('paused');
  });

  it('l’annulation jette la banque sans rien enregistrer', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon());
    await startPrivateTimer(id);
    avancer(300);
    await pausePrivateTimer(id);
    await cancelPrivateTimer(id);

    expect(await db.privateHabitLogs.count()).toBe(0);
    expect(timerState((await db.privateHabits.get(id))!)).toBe('idle');
  });

  it('arrêter un chrono jamais démarré n’écrit rien', async () => {
    const id = await createPrivateHabit(key, chronoBrouillon());
    await stopPrivateTimer(key, id, 'min');

    expect(await db.privateHabitLogs.count()).toBe(0);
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
