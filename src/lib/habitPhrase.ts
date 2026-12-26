import type { Weekday } from '../db/types.ts';
import { MAX_QUANTITY_VALUE } from './validation.ts';

/**
 * Comprend une habitude écrite en une phrase : « Lire 20 pages le lundi à 21h »
 * donne un nom, un objectif, des jours et un rappel. Pur, sans React ni Dexie.
 *
 * Règle de prudence : dans le doute, on ne reconnaît RIEN. Un mot laissé dans le
 * nom se voit et se corrige d'un geste ; un réglage inventé passe inaperçu.
 */

export type PhraseGoal =
  | { mode: 'quantity'; target: number; unit: string }
  | { mode: 'duration'; target: number; unit: 'min' | 's' };

export type FoundKind = 'days' | 'goal' | 'reminder';

export interface Found {
  kind: FoundKind;
  /** Les mots de la phrase, tels qu'écrits : montrés à l'écran, et repris pour annuler. */
  words: string;
}

export interface HabitPhrase {
  name: string;
  days?: Weekday[];
  /** « 3 fois par semaine », sans jour précis (1 à 6). Jamais avec `days`. */
  times?: number;
  /** « 2 fois par mois » (1 à 10). */
  monthly?: number;
  /** « tous les 3 jours », en jours. Avec un seul jour dans `days` quand la phrase le
   *  dit : « toutes les 2 semaines le lundi ». */
  every?: number;
  goal?: PhraseGoal;
  /** « HH:mm », comme `Habit.reminderTime`. */
  reminderTime?: string;
  found: Found[];
  /** Rythme écrit que l'app ne sait pas suivre (« 20 km par semaine »). */
  unsupported?: string;
}

const EVERY_DAY: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/** Les nombres se dictent autant qu'ils se tapent. */
export const NUMBER_WORDS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9,
  dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30, quarante: 40,
  cinquante: 50, soixante: 60, cent: 100, mille: 1000,
};

/** Unité écrite → unité affichée. Le singulier devient le pluriel usuel. */
export const UNITS: readonly [pattern: string, unit: string][] = [
  ['litres?|l', 'L'],
  ['centilitres?|cl', 'cl'],
  ['millilitres?|ml', 'ml'],
  ['kilom[eè]tres?|km', 'km'],
  ['m[eè]tres?', 'm'],
  ['verres?', 'verres'],
  ['tasses?', 'tasses'],
  ['pas', 'pas'],
  ['pages?', 'pages'],
  ['chapitres?', 'chapitres'],
  ['mots?', 'mots'],
  ['lignes?', 'lignes'],
  ['kcal|calories?', 'kcal'],
  ['portions?', 'portions'],
  ['pompes?', 'pompes'],
  ['squats?', 'squats'],
  ['abdos?', 'abdos'],
  ['longueurs?', 'longueurs'],
  ['fois', 'fois'],
];

const START = '(?<=^|[\\s,;(])';
const END = '(?=$|[\\s,;.!?)])';
const NUMBER = `\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+(?:[.,]\\d+)?|${Object.keys(NUMBER_WORDS).join('|')}`;
const UNIT = UNITS.map(([p]) => p).join('|');
const DAY = `(?:${DAY_NAMES.join('|')})s?`;
const DAY_LIST = `${DAY}(?:(?:\\s*[,/]\\s*|\\s+et\\s+|\\s+)(?:les?\\s+)?${DAY})*`;

export const re = (source: string) => new RegExp(START + source + END, 'iu');

/** « 3 fois par semaine », « 3x/semaine », « deux séances par mois ». */
const TIMES_A = '(?:fois|x|jours?|séances?)\\s*(?:par|/|chaque|la)\\s*';
const ONCE = '(?:(?:une|1) fois\\s+)?';

const RE = {
  times: re(`(${NUMBER})\\s*${TIMES_A}semaine`),
  monthly: re(`(${NUMBER})\\s*${TIMES_A}mois`),
  timesRange: re(`(?:${NUMBER})\\s*(?:à|ou|-)\\s*(?:${NUMBER})\\s*${TIMES_A}(?:semaine|mois)`),
  everyDays: re(`${ONCE}tous les\\s+(${NUMBER})\\s+jours`),
  everyWeeks: re(`${ONCE}toutes les\\s+(${NUMBER})\\s+semaines`),
  dayInN: re('(?:un|1) jour sur (deux|trois|quatre|[2-9])'),
  eachWeek: re(`${ONCE}(?:chaque semaine|toutes les semaines)`),
  eachMonth: re(`${ONCE}(?:chaque mois|tous les mois)`),
  unsupported: [
    re(`(?:${NUMBER})\\s*(?:${UNIT}|x|séances?|jours?|minutes?|mins?|heures?|h)\\s+(?:par|chaque)\\s+(?:semaine|mois|an)`),
    re(`tou(?:te)?s les\\s+(?:${NUMBER})\\s+(?:jours|semaines|mois|ans)`),
  ],
  time: re(`(?:rappel(?:le-moi)?\\s+)?(?:à|a|vers)\\s+(?:(\\d{1,2})\\s*(?:h|heures?|:)\\s*(\\d{2})?|(${Object.keys(NUMBER_WORDS).join('|')})\\s+heures?|(midi|minuit))`),
  except: re(`(?:tous les jours|chaque jour)?\\s*sauf\\s+(?:(?:les?|en)\\s+)?(${DAY_LIST}|week-?\\s?ends?)`),
  range: re(`du\\s+(${DAY})\\s+au\\s+(${DAY})`),
  everyDay: re('tous les jours|chaque jour|quotidiennement|par jour'),
  week: re('en semaine|les jours de semaine'),
  weekend: re('(?:(?:les?|chaque|tous les)\\s+)?week-?\\s?ends?'),
  days: re(`(?:(?:les?|chaque|tous les)\\s+)?(${DAY_LIST})(\\s+(?:matin|midi|après-midi|soir)s?)?`),
  halfHour: re('(?:pendant\\s+)?(?:une\\s+)?demi[- ]?heure'),
  quarter: re('(?:pendant\\s+)?(?:un\\s+)?quart d[’\']heure'),
  /* « avant 23 h », « de 8 h à 9 h » sont des horaires, pas des durées. */
  hours: new RegExp(
    `(?<=^|[\\s,;(])(?<!(?:avant|après|dès|vers|de|à|a|entre|et|jusqu[’']à)\\s+)(?:pendant\\s+)?(${NUMBER})\\s*(?:heures?|h)\\s*(\\d{2})?${END}`,
    'iu',
  ),
  minutes: re(`(?:pendant\\s+)?(${NUMBER})\\s*(minutes?|mins?|mn|secondes?|secs?|s)`),
  quantity: re(`(${NUMBER})\\s*(${UNIT})`),
} as const;

export function toNumber(raw: string): number {
  const word = NUMBER_WORDS[raw.toLowerCase()];
  return word ?? Number(raw.replace(/\s/g, '').replace(',', '.'));
}

export const inRange = (n: number) => Number.isFinite(n) && n > 0 && n <= MAX_QUANTITY_VALUE;

const dayIndex = (word: string) =>
  DAY_NAMES.findIndex((d) => word.toLowerCase().startsWith(d)) as Weekday;

function daysIn(list: string): Weekday[] {
  if (/week/i.test(list)) return [6, 0];
  const found = new Set((list.match(new RegExp(DAY, 'giu')) ?? []).map(dayIndex));
  return EVERY_DAY.filter((d) => found.has(d));
}

/** Rend propre ce qui reste d'une phrase dont on a retiré des mots. */
export function tidy(text: string): string {
  let t = text.replace(/\s+/g, ' ').replace(/\s+([,;.])/g, '$1');
  // Un petit mot de liaison laissé au bout n'introduit plus rien.
  for (let before = ''; before !== t; ) {
    before = t;
    t = t.trim().replace(/^[,;.]+|[,;]+$|\s*[:(]$|\s+(?:et|pendant|le|les|à|de|du|pour)$/giu, '');
  }
  return t.trim();
}

/** Tient la place d'un passage à ne pas interpréter (caractère à usage privé). */
const KEPT = '\uE000';

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Nom une fois l'objectif retiré. Ce qui suit la quantité doit rester du
 * français : « Boire 2 L d'eau » → « Boire de l'eau ». Quand on ne sait pas
 * raccorder (« Boire 3 verres de lait »), la quantité reste dans le nom.
 */
function nameWithoutGoal(text: string, words: string): string {
  const at = text.indexOf(words);
  const before = tidy(text.slice(0, at));
  const after = text.slice(at + words.length).trim();
  const bare = /^(?:faire|je fais)?$/iu.test(before);

  const complement = /^(?:de |d[’'])(.+)$/iu.exec(after);
  if (complement) {
    const rest = tidy(complement[1]!);
    if (/^eau\b/iu.test(rest) && !bare) return `${before} de l’${rest}`;
    if (/^une? /iu.test(rest) && !bare) return `${before} ${rest}`;
    // « Faire 30 min de sport » : le complément est l'habitude.
    if (bare && rest) return rest;
    return tidy(text);
  }
  if (bare && !after) return tidy(text);
  return tidy(`${before} ${after}`);
}

/**
 * @param ignored mots que l'utilisateur a demandé de ne pas interpréter : ils
 *   restent dans le nom (comparés sans tenir compte de la casse).
 */
export function parseHabitPhrase(phrase: string, ignored: readonly string[] = []): HabitPhrase {
  let rest = phrase.replace(/\s+/g, ' ').trim();
  const found: Found[] = [];
  const skip = new Set(ignored.map((w) => w.toLowerCase()));

  /** Cherche un motif, le retire de la phrase et le note comme compris. */
  function take(kind: FoundKind, pattern: RegExp, keep: (m: RegExpExecArray) => string = () => '') {
    const m = pattern.exec(rest);
    if (!m) return null;
    const words = m[0].trim();
    if (skip.has(words.toLowerCase())) return null;
    found.push({ kind, words });
    rest = `${rest.slice(0, m.index)} ${keep(m)} ${rest.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ');
    return m;
  }

  const result: Omit<HabitPhrase, 'name' | 'found'> = {};

  /* ── Nombre de fois, ou intervalle ── lu avant l'objectif : « 3 fois par semaine » ne
     doit surtout pas devenir « 3 fois par jour ». */
  const range = RE.timesRange.exec(rest);
  type Rhythm = Pick<HabitPhrase, 'days' | 'times' | 'monthly' | 'every'>;
  const whole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  /** Rythme rendu au nom, mis de côté pour que rien d'autre n'y pioche. */
  let kept = '';
  let rhythmRead = false;
  function readRhythm(pattern: RegExp, meaning: (n: number) => Rhythm | false) {
    const m = rhythmRead ? null : pattern.exec(rest);
    const rhythm = m && meaning(m[1] ? toNumber(m[1]) : 1);
    if (!m || !rhythm) return;
    rhythmRead = true;
    if (take('days', pattern)) Object.assign(result, rhythm);
    else {
      kept = m[0].trim();
      rest = rest.replace(kept, KEPT);
    }
  }
  if (range) {
    result.unsupported = range[0].trim();
  } else {
    readRhythm(RE.times, (n) => whole(n, 1, 7) && (n === 7 ? { days: EVERY_DAY } : { times: n }));
    readRhythm(RE.monthly, (n) => whole(n, 1, 10) && { monthly: n });
    // « Tous les quinze jours » se dit pour toutes les deux semaines.
    readRhythm(RE.everyDays, (n) => whole(n, 2, 90) && { every: n === 15 ? 14 : n });
    readRhythm(RE.everyWeeks, (n) => whole(n, 2, 12) && { every: n * 7 });
    readRhythm(RE.dayInN, (n) => ({ every: n }));
  }

  // Un rythme qu'on ne sait pas suivre bloque aussi l'objectif.
  if (!result.unsupported) for (const pattern of RE.unsupported) {
    const m = pattern.exec(rest);
    if (m) {
      result.unsupported = m[0].trim();
      break;
    }
  }

  // Après le tri ci-dessus : « 20 km chaque semaine » n'est pas une fois par semaine.
  if (!result.unsupported) {
    readRhythm(RE.eachWeek, () => ({ times: 1 }));
    readRhythm(RE.eachMonth, () => ({ monthly: 1 }));
  }

  /* ── Rappel ── (« de 7h à 8h » est une plage, pas une heure de rappel) */
  if (!/\bde \d{1,2} ?(?:h|heures?)(?: ?\d{2})? à /iu.test(rest)) {
    const m = RE.time.exec(rest);
    if (m) {
      const [, digits, minutes, word, noon] = m;
      const h = noon ? (/midi/i.test(noon) ? 12 : 0) : word ? toNumber(word) : Number(digits);
      const min = Number(minutes ?? 0);
      if (h < 24 && min < 60 && take('reminder', RE.time)) {
        result.reminderTime = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      }
    }
  }

  /* ── Jours ── */
  const beforeDays = { rest, count: found.length };
  if (!result.unsupported && !result.days) {
    let m: RegExpExecArray | null;
    if ((m = take('days', RE.except))) {
      const off = daysIn(m[1]!);
      result.days = EVERY_DAY.filter((d) => !off.includes(d));
    } else if ((m = take('days', RE.range))) {
      const from = EVERY_DAY.indexOf(dayIndex(m[1]!));
      const to = EVERY_DAY.indexOf(dayIndex(m[2]!));
      result.days =
        from <= to
          ? EVERY_DAY.slice(from, to + 1)
          : [...EVERY_DAY.slice(0, to + 1), ...EVERY_DAY.slice(from)];
    } else if (take('days', RE.everyDay)) {
      result.days = EVERY_DAY;
    } else if (take('days', RE.week)) {
      result.days = [1, 2, 3, 4, 5];
    } else if (take('days', RE.weekend)) {
      result.days = [6, 0];
    } else if ((m = take('days', RE.days, (d) => (d[2] ? `le ${d[2].trim()}` : '')))) {
      result.days = daysIn(m[1]!);
    }
  }
  if ((result.times || result.monthly || result.every) && result.days) {
    // « 3 fois par semaine : lundi, mercredi, vendredi » : les jours en disent plus.
    if (result.days.length === result.times) delete result.times;
    // « Toutes les 2 semaines le lundi » : le jour dit quand commencer.
    else if (!(result.every && result.every % 7 === 0 && result.days.length === 1)) {
      // Les deux se contredisent : les jours restent lisibles dans le nom.
      delete result.days;
      rest = beforeDays.rest;
      found.length = beforeDays.count;
    }
  }

  /* ── Objectif ── retiré en dernier : le nom se raccorde autour de lui. */
  let name = tidy(rest);
  if (!result.unsupported) {
    const goal = findGoal(name, skip);
    if (goal) {
      result.goal = goal.goal;
      found.push({ kind: 'goal', words: goal.words });
      name = nameWithoutGoal(name, goal.words);
    }
  }

  // Dans l'ordre où on les a écrits, pas celui où on les cherche.
  found.sort((a, b) => phrase.indexOf(a.words) - phrase.indexOf(b.words));

  // Tout a été compris et il ne reste aucun nom : la phrase entière en fait office.
  return { ...result, name: capitalize(name.replace(KEPT, kept) || tidy(phrase)), found };
}

function findGoal(text: string, skip: ReadonlySet<string>): { goal: PhraseGoal; words: string } | null {
  const read = (pattern: RegExp, build: (m: RegExpExecArray) => PhraseGoal) => {
    const m = pattern.exec(text);
    if (!m || skip.has(m[0].trim().toLowerCase())) return null;
    const goal = build(m);
    return inRange(goal.target) ? { goal, words: m[0].trim() } : null;
  };
  const minutes = (target: number): PhraseGoal => ({ mode: 'duration', target, unit: 'min' });

  return (
    read(RE.halfHour, () => minutes(30)) ??
    read(RE.quarter, () => minutes(15)) ??
    read(RE.hours, (m) => minutes(toNumber(m[1]!) * 60 + Number(m[2] ?? 0))) ??
    read(RE.minutes, (m) => ({
      mode: 'duration',
      target: toNumber(m[1]!),
      unit: /^s/i.test(m[2]!) ? 's' : 'min',
    })) ??
    read(RE.quantity, (m) => ({
      mode: 'quantity',
      target: toNumber(m[1]!),
      unit: UNITS.find(([p]) => new RegExp(`^(?:${p})$`, 'iu').test(m[2]!))![1],
    }))
  );
}
