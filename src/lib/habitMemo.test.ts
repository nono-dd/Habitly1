import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import { habitSignature } from './habitMemo.ts';

const habit: Habit = {
  id: 'h', name: 'Méditation', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' }, activeTimerStartedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', archived: false,
};

const log = (date: string, value?: number): HabitLog => ({
  id: date,
  habitId: 'h',
  date,
  createdAt: `${date}T08:00:00.000Z`,
  ...(value !== undefined ? { value } : {}),
});

const JOUR = '2026-06-29';
const sig = (h: Habit, l: HabitLog[], jour = JOUR) => habitSignature(h, l, jour);

describe('habitSignature', () => {
  it('invalide le cache lorsque la connaissance de la configuration passée change', () => {
    const logs = [log(JOUR, 2)];
    expect(sig(habit, logs)).not.toBe(sig({ ...habit, trackingVersions: [{ from: JOUR, tracking: { type: 'BOOLEAN' } }] }, logs));
    expect(sig(habit, logs)).not.toBe(sig({ ...habit, archived: true, archivedFrom: JOUR }, logs));
    expect(sig(habit, logs)).not.toBe(sig(habit, [{ ...logs[0]!, legacyComplete: true }]));
  });
  it('ignore l’identité des objets : même contenu, même signature', () => {
    // Dexie renvoie des objets neufs à chaque lecture — se fier aux références
    // ne mettrait jamais le cache en défaut… ni jamais à jour.
    const a = [log('2026-06-28'), log('2026-06-29')];
    const b = [log('2026-06-28'), log('2026-06-29')];
    expect(sig(habit, a)).toBe(sig(habit, b));
    expect(sig(habit, a)).toBe(sig({ ...habit }, a));
  });

  it('LE PIÈGE : éditer la valeur d’un jour ANCIEN change la signature', () => {
    // Ni le nombre de logs ni le plus récent ne bougent : c'est exactement le cas
    // qui afficherait une série périmée si la signature ne lisait pas tout.
    const eau: Habit = { ...habit, tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } };
    const avant = [log('2026-01-15', 2), log('2026-06-28', 2), log('2026-06-29', 2)];
    const apres = [log('2026-01-15', 0.5), log('2026-06-28', 2), log('2026-06-29', 2)];
    expect(sig(eau, avant)).not.toBe(sig(eau, apres));
  });

  it('une valeur DÉCIMALE qui atteint l’objectif change la signature (1 L → 1,5 L)', () => {
    // L'empreinte tronquait les décimales : la série restait affichée à 30 jours
    // alors que l'objectif du jour venait d'être atteint.
    const eau: Habit = { ...habit, tracking: { type: 'QUANTITY', unit: 'L', target: 1.5, inputMode: 'manual' } };
    expect(sig(eau, [log(JOUR, 1)])).not.toBe(sig(eau, [log(JOUR, 1.5)]));
  });

  it('une pause change la signature : elle décide des jours attendus', () => {
    const logs = [log(JOUR)];
    const passe: Habit = { ...habit, pauses: [{ from: '2026-06-28', until: JOUR }] };
    expect(sig(passe, logs)).not.toBe(sig(habit, logs));
    expect(sig(passe, logs)).not.toBe(sig({ ...habit, pauses: [{ from: '2026-06-28' }] }, logs));
  });

  it('la cible figée d’un jour entre dans la signature (elle décide du verdict)', () => {
    const jour = log(JOUR, 2);
    expect(sig(habit, [{ ...jour, target: 2 }])).not.toBe(sig(habit, [{ ...jour, target: 3 }]));
  });

  it('un log ajouté ou retiré change la signature', () => {
    const base = [log('2026-06-28'), log('2026-06-29')];
    expect(sig(habit, base)).not.toBe(sig(habit, [...base, log('2026-06-27')]));
    expect(sig(habit, base)).not.toBe(sig(habit, [base[0]!]));
  });

  it('un jour manquant au milieu ne se confond pas avec un jour présent', () => {
    const avecTrou = [log('2026-06-27'), log('2026-06-29')];
    const sansTrou = [log('2026-06-27'), log('2026-06-28')];
    expect(sig(habit, avecTrou)).not.toBe(sig(habit, sansTrou));
  });

  it('le changement de jour invalide (la série court jusqu’à aujourd’hui)', () => {
    const logs = [log('2026-06-29')];
    expect(sig(habit, logs, '2026-06-29')).not.toBe(sig(habit, logs, '2026-06-30'));
  });

  it('changer la fréquence invalide : les jours attendus ne sont plus les mêmes', () => {
    const logs = [log('2026-06-29')];
    const mwf: Habit = { ...habit, frequency: { type: 'SPECIFIC_DAYS', days: [1, 3, 5] } };
    expect(sig(habit, logs)).not.toBe(sig(mwf, logs));
  });

  it('changer l’objectif d’une habitude QUANTITY invalide', () => {
    const logs = [log('2026-06-29', 2)];
    const cible2: Habit = { ...habit, tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } };
    const cible3: Habit = { ...habit, tracking: { type: 'QUANTITY', unit: 'L', target: 3, inputMode: 'manual' } };
    expect(sig(cible2, logs)).not.toBe(sig(cible3, logs));
  });

  it('changer la couleur invalide (la grille en dépend)', () => {
    const logs = [log('2026-06-29')];
    expect(sig(habit, logs)).not.toBe(sig({ ...habit, color: '#5FD3A6' }, logs));
  });

  it('renommer n’invalide pas : le nom n’entre dans aucun calcul', () => {
    const logs = [log('2026-06-29')];
    expect(sig(habit, logs)).toBe(sig({ ...habit, name: 'Autre nom' }, logs));
  });

  it('liste vide : signature stable', () => {
    expect(sig(habit, [])).toBe(sig(habit, []));
  });
});
