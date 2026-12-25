import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  endOfWeek,
  startOfDay,
} from 'date-fns';
import { dayKey } from './frequency.ts';
import { NUMBER_WORDS, UNITS, capitalize, inRange, re, tidy, toNumber } from './habitPhrase.ts';

/**
 * Comprend un objectif écrit en une phrase : « Lire 12 livres en 6 mois » donne
 * un titre, un chiffre à atteindre et une échéance. Pur, sans React ni Dexie.
 *
 * Même prudence que pour les habitudes : dans le doute, on ne reconnaît rien.
 * Seule l'échéance quitte le titre : « Perdre 5 kg » sans son chiffre ne voudrait
 * plus rien dire.
 */

export interface GoalAmount {
  unit: string;
  /** Absent : le point de départ (un poids, un solde) reste à demander. */
  start?: number;
  /** Absent si seul l'écart est dit : la cible dépend alors du départ. */
  target?: number;
  /** « Perdre 5 kg » : −5. */
  delta?: number;
}

export interface GoalFound {
  kind: 'date' | 'amount';
  /** Les mots de la phrase, tels qu'écrits. */
  words: string;
}

export interface GoalPhrase {
  title: string;
  /** yyyy-MM-dd, toujours à venir. */
  targetDate?: string;
  amount?: GoalAmount;
  found: GoalFound[];
  /** Rythme écrit (« tous les jours ») : il se suit avec une habitude. */
  rhythm?: string;
}

/* ── Échéance ── */

const MONTHS = [
  'janvier', 'f[ée]vrier', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'ao[ûu]t', 'septembre', 'octobre', 'novembre', 'd[ée]cembre',
];
const MONTH = `(${MONTHS.join('|')})(?:\\s+(20\\d\\d)|\\s+prochain)?`;
const NUMBER = `\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+|\\d+(?:[.,]\\d+)?|${Object.keys(NUMBER_WORDS)
  .filter((w) => !/^une?$/.test(w))
  .join('|')}`;
const BY = 'avant|d[’\']ici|pour';
/** Ce qui introduit un jour précis. Obligatoire : « 15 mai » seul peut être un nom. */
const ON_DAY = `(?:(?:avant|d[’']ici|pour)\\s+(?:le|au)|jusqu[’']au|le)\\s+(?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\s+)?`;

const monthIndex = (word: string) => MONTHS.findIndex((m) => new RegExp(`^${m}$`, 'iu').test(word));

/** Date réelle, ou `null` : le 31 juin n'existe pas. */
function realDate(year: number, month: number, day: number): Date | null {
  const d = new Date(year, month, day);
  return d.getMonth() === month && d.getDate() === day ? d : null;
}

/** « avant » s'arrête la veille ; « d'ici » et « pour » visent le jour même. */
const boundary = (by: string | undefined, start: Date, end: Date) =>
  !by ? end : /^avant/i.test(by) ? addDays(start, -1) : start;

type DateRule = [pattern: RegExp, read: (m: RegExpExecArray, today: Date) => Date | null];

/** Sans année écrite, la prochaine fois que cette date arrive. */
function nextTime(today: Date, year: string | undefined, build: (year: number) => Date | null): Date | null {
  if (year) return build(Number(year));
  const thisYear = build(today.getFullYear());
  return thisYear && thisYear > today ? thisYear : build(today.getFullYear() + 1);
}

/* L'ordre compte : « le 15 mai » avant « mai », « fin 2027 » après « fin mai 2027 ». */
const DATE_RULES: DateRule[] = [
  [
    re(`${ON_DAY}(\\d{1,2}|1er)\\s+${MONTH}`),
    (m, today) => nextTime(today, m[3], (y) => realDate(y, monthIndex(m[2]!), parseInt(m[1]!, 10))),
  ],
  [
    re(`${ON_DAY}(\\d{1,2})/(\\d{1,2})(?:/(20\\d\\d))?`),
    (m, today) => nextTime(today, m[3], (y) => realDate(y, Number(m[2]) - 1, Number(m[1]))),
  ],
  [
    re(
      `(?:(${BY})\\s+)?(?:la\\s+)?(début|mi|fin)[\\s-]+(?:de\\s+|d[’']\\s*)?${MONTH}`,
    ),
    (m, today) =>
      nextTime(today, m[4], (y) => {
        const month = monthIndex(m[3]!);
        if (/^fin/i.test(m[2]!)) return endOfMonth(new Date(y, month, 1));
        return new Date(y, month, /^mi/i.test(m[2]!) ? 15 : 1);
      }),
  ],
  [
    re(`(?:(${BY})|en|courant|au mois d(?:e\\s|[’']))\\s*${MONTH}`),
    (m, today) =>
      nextTime(today, m[3], (y) => {
        const first = new Date(y, monthIndex(m[2]!), 1);
        return boundary(m[1], first, endOfMonth(first));
      }),
  ],
  [
    re(
      `(?:dans|en|d[’']ici|sous|pendant|sur)\\s+(?:moins\\s+de\\s+)?(?:les\\s+)?(\\d{1,3}|${Object.keys(NUMBER_WORDS).join('|')})\\s*(jours?|semaines?|mois|ans?|années?)(?!\\s+et\\s+demie?)`,
    ),
    (m, today) => {
      const n = toNumber(m[1]!);
      if (n < 1) return null;
      const unit = m[2]!.toLowerCase();
      if (unit.startsWith('j')) return addDays(today, n);
      if (unit.startsWith('s')) return addWeeks(today, n);
      if (unit.startsWith('m')) return addMonths(today, n);
      return n <= 50 ? addYears(today, n) : null;
    },
  ],
  [
    re(`(?:(?:${BY}|à)\\s+)?(?:la\\s+)?fin\\s+(?:de\\s+l[’']|d[’'])année|cette année`),
    (_m, today) => new Date(today.getFullYear(), 11, 31),
  ],
  [
    re('(avant\\s+)?l[’\'](?:année prochaine|an prochain)'),
    (m, today) => new Date(today.getFullYear() + (m[1] ? 0 : 1), 11, 31),
  ],
  [
    re(`(?:(?:${BY}|à)\\s+)?(?:la\\s+)?fin\\s+du\\s+mois|ce mois(?:-ci)?`),
    (_m, today) => endOfMonth(today),
  ],
  [re('le mois prochain'), (_m, today) => endOfMonth(addMonths(today, 1))],
  [
    re(`(?:(?:${BY}|à)\\s+)?(?:la\\s+)?fin\\s+de\\s+(?:la\\s+)?semaine|cette semaine`),
    (_m, today) => endOfWeek(today, { weekStartsOn: 1 }),
  ],
  [
    re(`(?:(${BY})|en)\\s+(20\\d\\d)|(?:(?:${BY})\\s+)?fin\\s+(20\\d\\d)`),
    (m) =>
      m[3]
        ? new Date(Number(m[3]), 11, 31)
        : boundary(m[1], new Date(Number(m[2]), 0, 1), new Date(Number(m[2]), 11, 31)),
  ],
  [
    re(`(?:(${BY})\\s+(?:cet\\s+|l[’'])|cet\\s+)été`),
    (m, today) =>
      nextTime(today, undefined, (y) => boundary(m[1], new Date(y, 5, 21), new Date(y, 7, 31))),
  ],
  [
    re(`(${BY}|à)\\s+Noël`),
    (m, today) => nextTime(today, undefined, (y) => new Date(y, 11, /^avant/i.test(m[1]!) ? 24 : 25)),
  ],
  [
    re(`(${BY}|à)\\s+la\\s+rentrée`),
    (m, today) => nextTime(today, undefined, (y) => new Date(y, /^avant/i.test(m[1]!) ? 7 : 8, /^avant/i.test(m[1]!) ? 31 : 1)),
  ],
];

/* ── Chiffre à atteindre ── */

const GOAL_UNITS: readonly [pattern: string, unit: string][] = [
  ['kilos?|kilogrammes?|kgs?', 'kg'],
  ['euros?|€', '€'],
  ['fcfa|francs?\\s+cfa', 'FCFA'],
  ['dollars?|\\$', '$'],
  ['pour\\s*cent|%', '%'],
  ['centim[eè]tres?|cm', 'cm'],
  ...UNITS,
];
/** Une durée n'est un objectif que dans « de 60 à 50 minutes ». */
const TIME_UNITS: readonly [pattern: string, unit: string][] = [
  ['minutes?|mins?', 'min'],
  ['heures?|h', 'h'],
];
const KNOWN = GOAL_UNITS.map(([p]) => p).join('|');
const TIME = TIME_UNITS.map(([p]) => p).join('|');
/** Un nom au pluriel : « 12 livres », « 5 pays ». */
const PLURAL = '\\p{L}{2,}[sx]';
/** Un adjectif ou une durée ne dit pas ce qu'on compte. */
const NOT_COUNTED =
  /^(?:ans|années|mois|jours|semaines|heures|minutes|mins|secondes|secs|dans|sans|sous|vers|plus|fois|nouve(?:aux|lles)|premi(?:ers|ères)|derni(?:ers|ères)|prochaine?s|grande?s|petite?s|bon(?:s|nes)|beaux|belles|autres|gros|grosses|vrais|vraies)$/iu;

const RE = {
  rhythm: re(
    `(?:tous les|toutes les|chaque)\\s+(?:jours?|matins?|soirs?|semaines?|mois|lundis?|mardis?|mercredis?|jeudis?|vendredis?|samedis?|dimanches?|week-?ends?)|(?:(?:${NUMBER}|une?)\\s*(?:fois|x|jours?|séances?)\\s*)?(?:par|/)\\s*(?:jour|semaine|mois)|quotidiennement`,
  ),
  fromTo: re(
    `de\\s+(${NUMBER}|zéro)\\s*(?:(?:${KNOWN}|${TIME})\\s+)?à\\s+(${NUMBER}|zéro)\\s*(${KNOWN}|${TIME}|${PLURAL})`,
  ),
  amount: re(`(${NUMBER})\\s*(${KNOWN}|${PLURAL})`),
  /** « 10 km en 50 minutes » : c'est le temps qui compte, pas la distance. */
  timed: re(`en\\s+(?:moins\\s+de\\s+)?(?:${NUMBER}|une?)\\s*(?:${TIME})\\s*\\d{0,2}`),
} as const;

const LOSE = /(?:^|\s)(?:perdre|maigrir|mincir)(?:\s+de)?$/iu;
const GAIN = /(?:^|\s)(?:prendre|gagner|grossir)(?:\s+de)?$/iu;
const REACH =
  /(?:^|\s)(?:atteindre|peser|avoir|(?:arriver|descendre|monter|passer|revenir|tomber)\s+(?:à|sous))$/iu;
/** « un 10 km », « un trail de 30 km » : le chiffre décrit, il ne compte pas. */
const DESCRIBES = /(?:^|\s)(?:une?|le|ce|cette|mon|ma|du|au|(?<!(?:plus|moins)\s)de)$/iu;
/** Mesures qu'on ne commence jamais à zéro. */
const LEVEL_UNITS = ['kg', '%', 'cm'];

const number = (raw: string) => (/^zéro$/i.test(raw) ? 0 : toNumber(raw));

function unitOf(word: string): string {
  const known = [...GOAL_UNITS, ...TIME_UNITS].find(([p]) => new RegExp(`^(?:${p})$`, 'iu').test(word));
  return known?.[1] ?? word.toLowerCase();
}

function findFromTo(text: string): { amount: GoalAmount; words: string } | null {
  const m = RE.fromTo.exec(text);
  if (!m) return null;
  const [start, target, unit] = [number(m[1]!), number(m[2]!), unitOf(m[3]!)];
  // « de 7 à 9 h » est un horaire.
  if (unit === 'h' || start === target || NOT_COUNTED.test(unit)) return null;
  if (![start, target].every((n) => n === 0 || inRange(n))) return null;
  return { amount: { unit, start, target }, words: m[0].trim() };
}

function findAmount(text: string): { amount: GoalAmount; words: string } | null {
  if (RE.timed.test(text)) return null;
  const m = RE.amount.exec(text);
  if (!m) return null;
  const n = toNumber(m[1]!);
  const unit = unitOf(m[2]!);
  const known = GOAL_UNITS.some(([, u]) => u === unit);
  if (!inRange(n)) return null;
  // « les élections 2027 municipales » : une année, pas un nombre.
  if (!known && (n < 2 || NOT_COUNTED.test(m[2]!) || (n >= 1900 && n < 2100))) return null;

  const before = text.slice(0, m.index).trim();
  const words = m[0].trim();
  if (LOSE.test(before)) return { amount: { unit, delta: -n }, words };
  if (unit === 'kg' && GAIN.test(before)) return { amount: { unit, delta: n }, words };
  if (DESCRIBES.test(before)) return null;
  if (LEVEL_UNITS.includes(unit) || REACH.test(before)) return { amount: { unit, target: n }, words };
  return { amount: { unit, start: 0, target: n }, words };
}

/**
 * @param now sert à résoudre « en mai » ou « dans 3 mois ».
 * @param ignored mots que l'utilisateur a demandé de ne pas interpréter.
 */
export function parseGoalPhrase(phrase: string, now: Date, ignored: readonly string[] = []): GoalPhrase {
  const today = startOfDay(now);
  const skip = new Set(ignored.map((w) => w.toLowerCase()));
  const skipped = (words: string) => skip.has(words.toLowerCase());
  const result: Omit<GoalPhrase, 'title' | 'found'> = {};
  const found: GoalFound[] = [];
  let rest = phrase.replace(/\s+/g, ' ').trim();

  for (const [pattern, read] of DATE_RULES) {
    const m = pattern.exec(rest);
    if (!m) continue;
    const words = m[0].trim();
    const date = read(m, today);
    if (skipped(words) || !date || date <= today) continue;
    result.targetDate = dayKey(date);
    found.push({ kind: 'date', words });
    rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    break;
  }
  const title = tidy(rest);

  // « de 10 à 5 cigarettes par jour » dit tout : le rythme fait partie de la mesure.
  const fromTo = findFromTo(title);
  const rhythm = fromTo ? null : RE.rhythm.exec(title);
  if (rhythm) result.rhythm = rhythm[0].trim();
  const amount = fromTo ?? (rhythm ? null : findAmount(title));
  if (amount && !skipped(amount.words)) {
    result.amount = amount.amount;
    found.push({ kind: 'amount', words: amount.words });
  }

  found.sort((a, b) => phrase.indexOf(a.words) - phrase.indexOf(b.words));
  return { ...result, title: capitalize(title || tidy(phrase)), found };
}
