import { describe, it, expect } from 'vitest';
import type {
  VaultMeta,
  StoredPrivateHabit,
  StoredPrivateHabitLog,
  StoredPrivateJournalEntry,
} from '../db/types.ts';
import { buildPrivateVaultBackup, parsePrivateVaultBackup } from './privateBackup.ts';

const vault: VaultMeta = {
  id: 'default',
  salt: 'c2FsdA==',
  verifier: { iv: 'aXY=', cipher: 'Y2lwaGVy' },
};
const habit: StoredPrivateHabit = {
  id: 'h',
  createdAt: '2026-01-01T00:00:00.000Z',
  archived: false,
  activeTimerStartedAt: null,
  iv: 'aXY=',
  cipher: 'Y2lwaGVy',
};
const log: StoredPrivateHabitLog = { id: 'l', habitId: 'h', date: '2026-06-29', iv: 'aXY=', cipher: 'Y2lwaGVy' };
const entry: StoredPrivateJournalEntry = { id: 'e', createdAt: '2026-06-29T08:00:00.000Z', iv: 'aXY=', cipher: 'Y2lwaGVy' };

it('refuse les métadonnées de chronomètre corrompues sans accepter de valeur inventée', () => {
  const base = buildPrivateVaultBackup(vault, [habit], [], []);
  for (const patch of [{activeTimerStartedAt:'invalide'}, {timerAccumulatedMs:-1}, {timerAccumulatedMs:'5'}, {timerAccumulatedMs:1.5}]) {
    expect(parsePrivateVaultBackup({...base, privateHabits:[{...habit,...patch}]}).ok).toBe(false);
  }
});

describe('buildPrivateVaultBackup / parsePrivateVaultBackup', () => {
  it('refuse les doublons et les suivis privés orphelins', () => {
    const base = buildPrivateVaultBackup(vault,[habit],[log],[entry]);
    expect(parsePrivateVaultBackup({...base,privateHabits:[habit,habit]}).ok).toBe(false);
    expect(parsePrivateVaultBackup({...base,privateHabits:[]}).ok).toBe(false);
    expect(parsePrivateVaultBackup({...base,privateJournalEntries:[entry,entry]}).ok).toBe(false);
  });

  it('ne laisse pas entrer des champs de contenu en clair ajoutés au fichier', () => {
    const base = buildPrivateVaultBackup(vault,[habit],[log],[entry]);
    const result = parsePrivateVaultBackup({...base,
      privateHabits:[{...habit,name:'SECRET'}], privateHabitLogs:[{...log,note:'SECRET'}],
      privateJournalEntries:[{...entry,text:'SECRET'}]});
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result)).not.toContain('SECRET');
  });
  it('aller-retour : jamais déchiffré, structure identique', () => {
    const file = buildPrivateVaultBackup(vault, [habit], [log], [entry]);
    const result = parsePrivateVaultBackup(JSON.parse(JSON.stringify(file)));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.vault).toEqual(vault);
      expect(result.data.privateHabits).toEqual([habit]);
      expect(result.data.privateHabitLogs).toEqual([log]);
      expect(result.data.privateJournalEntries).toEqual([entry]);
    }
  });

  it('l’heure d’un rappel ne sort pas de l’appareil, et n’entre pas par un fichier', () => {
    const reminded = { ...habit, reminder: { time: '21:00', frequency: { type: 'DAILY' as const } } };
    const file = buildPrivateVaultBackup(vault, [reminded], [], []);
    expect(JSON.stringify(file)).not.toContain('21:00');
    const result = parsePrivateVaultBackup({ ...file, privateHabits: [reminded] });
    expect(result.ok && result.data.privateHabits).toEqual([habit]);
  });

  it('rejette un fichier avec le marqueur "app" public (empêche l’import croisé public/privé)', () => {
    const result = parsePrivateVaultBackup({
      app: 'habit-tracker',
      vault,
      privateHabits: [],
      privateHabitLogs: [],
      privateJournalEntries: [],
    });
    expect(result.ok).toBe(false);
  });

  it('rejette un fichier sans objet "vault" valide', () => {
    const result = parsePrivateVaultBackup({
      app: 'habit-tracker-private',
      vault: { id: 'default' }, // pas de salt/verifier
      privateHabits: [],
      privateHabitLogs: [],
      privateJournalEntries: [],
    });
    expect(result.ok).toBe(false);
  });

  it('rejette un enregistrement sans iv/cipher (jamais de contenu en clair accepté)', () => {
    const result = parsePrivateVaultBackup({
      app: 'habit-tracker-private',
      vault,
      privateHabits: [{ id: 'h', createdAt: '2026-01-01T00:00:00.000Z', archived: false, name: 'Fuite en clair' }],
      privateHabitLogs: [],
      privateJournalEntries: [],
    });
    expect(result.ok).toBe(false);
  });

  it('accepte un fichier sans exportedAt en retombant sur la date courante', () => {
    const result = parsePrivateVaultBackup({
      app: 'habit-tracker-private',
      vault,
      privateHabits: [],
      privateHabitLogs: [],
      privateJournalEntries: [],
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(typeof result.data.exportedAt).toBe('string');
  });
});
