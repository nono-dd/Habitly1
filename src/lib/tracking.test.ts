import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import {
  plural,
  unitFor,
  isDayComplete,
  correctQuantity,
  quickAmounts,
  currentTarget,
  targetOf,
  progressPct,
  formatNumber,
  formatValue,
  formatProgress,
  computeElapsedValue,
  elapsedValueFromMs,
  timerElapsedMs,
  timerState,
  timerTargetMs,
  NBSP, checked, unchecked, withNote } from './tracking.ts';

/* Les séparateurs de milliers ne sont JAMAIS écrits en littéral dans ce
   fichier : une espace insécable est indiscernable d'une espace ordinaire dans
   un source, donc une assertion qui échoue serait illisible (et increlisible à
   corriger). On compose avec `NBSP`, la constante du module, et on nomme
   l'espace fine d'ICU par son point de code. */
const NNBSP = String.fromCharCode(0x202f); // U+202F, ce qu'ICU peut produire

const base: Omit<Habit, 'tracking'> = {
  id: 'h', name: 'Test', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, createdAt: '2026-01-01T00:00:00.000Z', archived: false,
  activeTimerStartedAt: null,
};
const boolHabit: Habit = { ...base, tracking: { type: 'BOOLEAN' } };
const waterHabit: Habit = {
  ...base,
  tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' },
};

const log = (value?: number): HabitLog => ({
  id: 'l', habitId: 'h', date: '2026-06-29', createdAt: '2026-06-29T08:00:00.000Z',
  ...(value !== undefined ? { value } : {}),
});

describe('isDayComplete', () => {
  it('BOOLEAN : complet dès qu’un log existe', () => {
    expect(isDayComplete(boolHabit, log())).toBe(true);
    expect(isDayComplete(boolHabit, undefined)).toBe(false);
  });

  it('QUANTITY : incomplet sous l’objectif, complet à l’objectif ou au-delà', () => {
    expect(isDayComplete(waterHabit, log(1.5))).toBe(false);
    expect(isDayComplete(waterHabit, log(2))).toBe(true);
    expect(isDayComplete(waterHabit, log(3))).toBe(true);
  });

  it('QUANTITY : aucun log => incomplet', () => {
    expect(isDayComplete(waterHabit, undefined)).toBe(false);
  });

  it('QUANTITY : log sans value (défensif) => incomplet si target > 0', () => {
    expect(isDayComplete(waterHabit, log(undefined))).toBe(false);
  });

  it('habitude ancienne sans `tracking` => repli BOOLEAN', () => {
    const legacy = { ...boolHabit, tracking: undefined } as unknown as Habit;
    expect(isDayComplete(legacy, log())).toBe(true);
  });
});

const checklistHabit: Habit = {
  ...base,
  tracking: {
    type: 'CHECKLIST',
    items: [
      { id: 'i1', label: 'Échauffement' },
      { id: 'i2', label: 'Cardio' },
    ],
  },
};

/** Check-in de checklist : `value` reste le miroir du nombre d'étapes cochées,
 *  comme le garantit `toggleChecklistItem` à l'écriture. */
const checkLog = (checked: string[], target?: number): HabitLog => ({
  ...log(checked.length),
  checkedItems: checked,
  ...(target !== undefined ? { target } : {}),
});

describe('isDayComplete — CHECKLIST', () => {
  it('complet seulement quand TOUTES les étapes sont cochées', () => {
    expect(isDayComplete(checklistHabit, checkLog([]))).toBe(false);
    expect(isDayComplete(checklistHabit, checkLog(['i1']))).toBe(false);
    expect(isDayComplete(checklistHabit, checkLog(['i1', 'i2']))).toBe(true);
  });

  it('aucun log => incomplet', () => {
    expect(isDayComplete(checklistHabit, undefined)).toBe(false);
  });

  it('RM-H02 : une checklist vide ne devient pas une réussite sans réalisation', () => {
    const vide: Habit = { ...base, tracking: { type: 'CHECKLIST', items: [] } };
    expect(isDayComplete(vide, checkLog([]))).toBe(false);
  });
});

describe('cible figée sur le check-in (`HabitLog.target`)', () => {
  it('ajouter une étape ne casse PAS les jours déjà validés', () => {
    // Le cœur de la décision : 2 étapes cochées sur 2 le jour J, puis une
    // troisième étape ajoutée à la routine. Sans cible figée, ce jour
    // repasserait à 2/3 — série cassée et heatmap vidée rétroactivement.
    const jourValide = checkLog(['i1', 'i2'], 2);
    const habitEtendue: Habit = {
      ...base,
      tracking: {
        type: 'CHECKLIST',
        items: [
          { id: 'i1', label: 'Échauffement' },
          { id: 'i2', label: 'Cardio' },
          { id: 'i3', label: 'Étirements' },
        ],
      },
    };
    expect(isDayComplete(habitEtendue, jourValide)).toBe(true);
  });

  it('relever son objectif chiffré ne réécrit pas le passé non plus', () => {
    const jourA2L: HabitLog = { ...log(2), target: 2 };
    const habitPlusExigeante: Habit = {
      ...base,
      tracking: { type: 'QUANTITY', unit: 'L', target: 3, inputMode: 'manual' },
    };
    expect(isDayComplete(habitPlusExigeante, jourA2L)).toBe(true);
  });

  it('un check-in SANS cible figée retombe sur la cible courante (ancien comportement)', () => {
    // Rétrocompatibilité : les logs écrits avant ce champ n'ont pas de `target`.
    // Ils restent jugés comme avant — c'est ce qui évite toute migration.
    const ancienLog = log(2); // pas de `target`
    const plusExigeante: Habit = {
      ...base,
      tracking: { type: 'QUANTITY', unit: 'L', target: 3, inputMode: 'manual' },
    };
    expect(isDayComplete(plusExigeante, ancienLog)).toBe(false);
    expect(isDayComplete(waterHabit, ancienLog)).toBe(true); // cible courante = 2
  });

  it('targetOf : le log prime sur l’habitude, sinon repli sur la cible courante', () => {
    const tracking = waterHabit.tracking;
    expect(targetOf(tracking, { ...log(1), target: 7 })).toBe(7);
    expect(targetOf(tracking, log(1))).toBe(2);
    expect(targetOf(tracking, undefined)).toBe(2);
  });

  it('currentTarget : objectif, nombre d’étapes, ou 0 pour BOOLEAN', () => {
    expect(currentTarget(waterHabit.tracking)).toBe(2);
    expect(currentTarget(checklistHabit.tracking)).toBe(2);
    expect(currentTarget(boolHabit.tracking)).toBe(0);
  });
});

describe('correctQuantity', () => {
  const eau = waterHabit.tracking;

  it('remplace la valeur en gardant la cible figée et la note', () => {
    expect(correctQuantity({ value: 30, target: 1.5, note: 'gourde' }, 3, eau)).toEqual({
      value: 3, target: 1.5, note: 'gourde',
    });
  });

  it('fige l’objectif courant quand le jour n’a pas encore de saisie', () => {
    expect(correctQuantity(undefined, 1, eau)).toEqual({ value: 1, target: 2 });
  });

  it('à zéro, supprime le check-in — sauf s’il porte une note', () => {
    expect(correctQuantity({ value: 3, target: 2 }, 0, eau)).toBeNull();
    expect(correctQuantity({ value: 3, target: 2, note: 'malade' }, 0, eau)).toEqual({
      value: 0, target: 2, note: 'malade',
    });
  });

  it('à zéro, un ancien jour « fait » (cible 0) ne reste pas validé', () => {
    const corrige = correctQuantity({ target: 0, note: 'x' }, 0, eau)!;
    expect(isDayComplete(waterHabit, { ...log(), ...corrige })).toBe(false);
  });
});

describe('quickAmounts', () => {
  it('propose des ajouts ronds, croissants, qui ne dépassent pas l’objectif', () => {
    expect(quickAmounts(2, 'L')).toEqual([0.25, 0.5, 1]);
    expect(quickAmounts(20, 'pages')).toEqual([2, 5, 10]);
    expect(quickAmounts(10000, 'pas')).toEqual([1000, 2000, 5000]);
  });

  it('ne coupe pas une unité entière en fractions', () => {
    expect(quickAmounts(1, 'verres')).toEqual([1]);
    for (const a of quickAmounts(8, 'verres')) expect(Number.isInteger(a)).toBe(true);
  });
});

describe('progressPct', () => {
  it('ratio borné à 100, même en cas de dépassement', () => {
    expect(progressPct(waterHabit.tracking, 1)).toBe(50);
    expect(progressPct(waterHabit.tracking, 2)).toBe(100);
    expect(progressPct(waterHabit.tracking, 5)).toBe(100);
  });

  it('vaut 0 pour BOOLEAN et sans valeur', () => {
    expect(progressPct(boolHabit.tracking, 3)).toBe(0);
    expect(progressPct(waterHabit.tracking, undefined)).toBe(0);
  });

  it('compte les étapes cochées pour une CHECKLIST', () => {
    expect(progressPct(checklistHabit.tracking, 1)).toBe(50);
  });

  it('ne divise pas par zéro sur une checklist vide', () => {
    expect(progressPct({ type: 'CHECKLIST', items: [] }, 0)).toBe(0);
  });
});

describe('formatNumber', () => {
  it('groupe les milliers', () => {
    expect(formatNumber(10000)).toBe(`10${NBSP}000`);
    expect(formatNumber(1234567)).toBe(`1${NBSP}234${NBSP}567`);
  });

  it('ne groupe pas en dessous de 1000', () => {
    expect(formatNumber(999)).toBe('999');
    expect(formatNumber(0)).toBe('0');
  });

  it('utilise la virgule décimale et arrondit à 2 décimales', () => {
    expect(formatNumber(1.5)).toBe('1,5');
    expect(formatNumber(1.23456)).toBe('1,23');
  });

  it('sépare avec une INSÉCABLE : « 10 » ne peut pas finir seul en bout de ligne', () => {
    expect(formatNumber(10000)).not.toContain(' '); // jamais d'espace ordinaire
    expect(NBSP.codePointAt(0)).toBe(0x00a0);
  });

  it('normalise l’espace fine insécable d’ICU (U+202F) en insécable ordinaire', () => {
    // Selon sa version d'ICU, `toLocaleString('fr-FR')` rend U+202F ou U+00A0.
    // Sans cette normalisation, la sortie — donc ces tests — dépendrait de la
    // version de Node qui les exécute.
    expect(formatNumber(10000)).not.toContain(NNBSP);
  });
});

describe('formatValue / formatProgress', () => {
  it('formate une valeur avec unité', () => {
    expect(formatValue(waterHabit, 1.5)).toBe('1,5 L');
  });

  it('arrondit à 2 décimales', () => {
    expect(formatValue(waterHabit, 1.23456)).toBe('1,23 L');
  });

  it('formatProgress affiche valeur / objectif', () => {
    expect(formatProgress(waterHabit, 1.5)).toBe('1,5 / 2 L');
  });

  it('formatProgress groupe les milliers des DEUX nombres', () => {
    const steps: Habit = {
      ...base,
      tracking: { type: 'QUANTITY', unit: 'pas', target: 10000, inputMode: 'manual' },
    };
    expect(formatProgress(steps, 3500)).toBe(`3${NBSP}500 / 10${NBSP}000 pas`);
  });

  it('formatProgress vide pour une habitude BOOLEAN', () => {
    expect(formatProgress(boolHabit, 1)).toBe('');
  });
});

describe('formatProgress — CHECKLIST', () => {
  it('affiche cochées / total', () => {
    expect(formatProgress(checklistHabit, 1)).toBe('1 / 2 étapes');
  });
});

describe('timerTargetMs', () => {
  it('minutes (comportement historique)', () => {
    expect(timerTargetMs({ type: 'QUANTITY', unit: 'min', target: 5, inputMode: 'timer' })).toBe(300_000);
  });

  it('secondes quand l’unité est « s »', () => {
    expect(timerTargetMs({ type: 'QUANTITY', unit: 's', target: 30, inputMode: 'timer' })).toBe(30_000);
  });
});

describe('timerState / timerElapsedMs — pause', () => {
  const T = (s: string) => new Date(s);

  it('les trois états se lisent sans énumération stockée', () => {
    expect(timerState({ activeTimerStartedAt: null })).toBe('idle');
    expect(timerState({ activeTimerStartedAt: '2026-06-29T08:00:00.000Z' })).toBe('running');
    expect(timerState({ activeTimerStartedAt: null, timerAccumulatedMs: 5_000 })).toBe('paused');
  });

  it('une banque à 0 reste une PAUSE (c’est la présence qui compte, pas la valeur)', () => {
    // Mettre en pause aussitôt après avoir démarré met 0 ms de côté. Un test
    // `> 0` ferait alors passer ce chrono pour un chrono au repos : bouton
    // « Reprendre » disparu et temps couru perdu.
    expect(timerState({ activeTimerStartedAt: null, timerAccumulatedMs: 0 })).toBe('paused');
  });

  it('en marche : banque + segment courant', () => {
    const habit = { activeTimerStartedAt: '2026-06-29T08:00:00.000Z', timerAccumulatedMs: 60_000 };
    // 1 min en banque + 30 s de segment = 90 s.
    expect(timerElapsedMs(habit, T('2026-06-29T08:00:30.000Z'))).toBe(90_000);
  });

  it('en pause : le temps est FIGÉ, l’horloge n’avance plus le compteur', () => {
    const enPause = { activeTimerStartedAt: null, timerAccumulatedMs: 90_000 };
    expect(timerElapsedMs(enPause, T('2026-06-29T08:00:30.000Z'))).toBe(90_000);
    // Une heure plus tard, toujours 90 s : c'est tout l'intérêt de la pause.
    expect(timerElapsedMs(enPause, T('2026-06-29T09:00:00.000Z'))).toBe(90_000);
  });

  it('sans banque, se comporte exactement comme avant la pause', () => {
    // Rétrocompatibilité : les habitudes d'avant ce champ n'ont pas de banque.
    const habit = { activeTimerStartedAt: '2026-06-29T08:00:00.000Z' };
    expect(timerElapsedMs(habit, T('2026-06-29T08:05:00.000Z'))).toBe(300_000);
    expect(timerState(habit)).toBe('running');
  });

  it('ne retranche jamais du temps acquis si l’horloge locale recule', () => {
    const habit = { activeTimerStartedAt: '2026-06-29T08:00:00.000Z', timerAccumulatedMs: 60_000 };
    expect(timerElapsedMs(habit, T('2026-06-29T07:59:00.000Z'))).toBe(60_000);
  });

  it('un cycle marche/pause/reprise cumule bien les deux segments', () => {
    // 2 min courues, pause, puis reprise et 3 min de plus → 5 min au total.
    const apresPause = { activeTimerStartedAt: null, timerAccumulatedMs: 120_000 };
    const reprise = { activeTimerStartedAt: '2026-06-29T09:00:00.000Z', timerAccumulatedMs: 120_000 };
    expect(timerElapsedMs(apresPause, T('2026-06-29T08:30:00.000Z'))).toBe(120_000);
    expect(elapsedValueFromMs('min', timerElapsedMs(reprise, T('2026-06-29T09:03:00.000Z')))).toBe(5);
  });
});

describe('elapsedValueFromMs', () => {
  it('convertit et arrondit selon l’unité', () => {
    expect(elapsedValueFromMs('min', 750_000)).toBe(13); // 12,5 min → 13
    expect(elapsedValueFromMs('s', 42_400)).toBe(42);
  });
});

describe('computeElapsedValue', () => {
  const start = '2026-06-29T08:00:00.000Z';

  it('minutes arrondies au plus proche', () => {
    expect(computeElapsedValue('min', start, new Date('2026-06-29T08:12:30.000Z'))).toBe(13);
  });

  it('secondes quand l’unité est « s »', () => {
    expect(computeElapsedValue('s', start, new Date('2026-06-29T08:00:42.400Z'))).toBe(42);
  });

  it('ne renvoie jamais de valeur négative (horloge locale en retard)', () => {
    const now = new Date('2026-06-29T07:59:00.000Z');
    expect(computeElapsedValue('min', start, now)).toBe(0);
    expect(computeElapsedValue('s', start, now)).toBe(0);
  });
});

describe('accord au nombre', () => {
  it('le pluriel commence à deux', () => {
    expect([0, 1, 1.5, 2].map((n) => plural(n, 'jour'))).toEqual(['0 jour', '1 jour', '1,5 jour', '2 jours']);
    expect([1, 2].map((n) => unitFor(n, 'pages'))).toEqual(['page', 'pages']);
  });
  it('laisse les unités dont le « s » n’est pas un pluriel, et celles écrites à la main', () => {
    expect(['pas', 'fois', 'L', 's', 'tapis'].map((u) => unitFor(1, u))).toEqual(['pas', 'fois', 'L', 's', 'tapis']);
  });
});

describe('jour qui ne porte qu’une note', () => {
  const byNote = { id: 'l', habitId: 'h', date: '2026-08-12', createdAt: '', value: 0, target: 1, note: 'Malade' };

  it('n’est pas fait, et la note vidée l’efface', () => {
    expect(withNote(undefined, 'Malade', { type: 'BOOLEAN' })).toEqual({ value: 0, target: 1, note: 'Malade' });
    expect(withNote(byNote, '', { type: 'BOOLEAN' })).toBeNull();
    expect(withNote({ ...byNote, value: 3 }, '', { type: 'BOOLEAN' })).toMatchObject({ value: 3, note: '' });
  });

  it('coché il devient un jour fait, décoché il garde sa note', () => {
    const done = checked(byNote);
    expect(done).not.toHaveProperty('value');
    expect(unchecked(done)).toMatchObject({ value: 0, target: 1, note: 'Malade' });
    expect(unchecked({ createdAt: '' })).toBeNull();
  });
});
