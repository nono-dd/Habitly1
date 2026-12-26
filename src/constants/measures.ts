import { plainText } from './habitLooks.ts';

/**
 * Comment se compte une habitude ou un objectif, d'après son nom : l'eau en litres
 * ou en verres, la lecture en pages. Sans cela, il faudrait choisir un type de
 * suivi puis écrire soi-même une unité pourtant évidente. Pur, comme `habitLooks`.
 */
export interface Measure {
  /** `duration` : mesurée au chronomètre. */
  mode: 'quantity' | 'duration';
  unit: string;
  target: number;
}

const count = (unit: string, target: number): Measure => ({ mode: 'quantity', unit, target });
const minutes = (target: number): Measure => ({ mode: 'duration', unit: 'min', target });
const seconds = (target: number): Measure => ({ mode: 'duration', unit: 's', target });

/* Mots sans accents ; le premier qui correspond gagne. Deux unités au plus : le reste
   est sous « Autre », et la liste tient sur deux rangées au téléphone. */
const HABIT_MEASURES: readonly [words: RegExp, measures: readonly Measure[]][] = [
  [/\b(?:boire|bois)\b.*\beau\b|^eau$|\bhydratation\b|\b[ms].hydrater\b/, [count('L', 2), count('verres', 8)]],
  [/\bpompes?\b/, [count('pompes', 20)]],
  [/\bsquats?\b/, [count('squats', 20)]],
  [/\babdos?\b/, [count('abdos', 20), minutes(5)]],
  [/\b(?:gainage|planche)\b/, [seconds(60), minutes(5)]],
  [/\b(?:fruits?|legumes?)\b/, [count('portions', 5)]],
  [/\b(?:calories?|kcal)\b/, [count('kcal', 2000)]],
  [/\b(?:lire|lecture|livres?|romans?)\b/, [count('pages', 20), minutes(15)]],
  [/\b(?:nager|natation|piscine)\b/, [count('longueurs', 20), minutes(30)]],
  [/\bvelo\b/, [count('km', 10), minutes(30)]],
  [/\b(?:courir|course|footing|jogging)\b/, [count('km', 5), minutes(30)]],
  [/\b(?:marcher|marche|promenade|promener|randonnee)\b/, [count('pas', 10000), minutes(30)]],
  [/\b(?:vocabulaire|mots)\b/, [count('mots', 10), minutes(15)]],
  [/\b(?:ecrire|ecriture)\b/, [count('mots', 500), minutes(15)]],
];

/** « Boire moins d'alcool » : ce qu'on évite se coche, il ne se compte pas. */
const AVOID = /\b(?:moins|sans|arreter|eviter|limiter|reduire|stop|pas d[e’'])/;

/**
 * Noms qui ne disent rien d'autre que ce qu'ils comptent. Strict exprès : « Boire de
 * l'eau au réveil » ou « un grand verre d'eau » ne veulent pas dire 2 litres.
 */
const OBVIOUS =
  /^(?:(?:bien |mieux )?boire (?:(?:plus|assez|beaucoup) )?(?:de l.|d.)?eau|eau|hydratation|(?:bien |mieux )?[ms].hydrater|(?:faire )?(?:des |mes )?(?:pompes|squats|abdos))$/;

/** Façons de compter proposées pour ce nom ; à défaut, le temps passé. */
export function habitMeasures(name: string): readonly Measure[] {
  const text = plainText(name);
  const known = AVOID.test(text) ? undefined : HABIT_MEASURES.find(([words]) => words.test(text));
  return known?.[1] ?? [minutes(10)];
}

/** La mesure à prendre d'office, quand le nom ne laisse aucun doute. */
export function obviousMeasure(name: string): Measure | undefined {
  return OBVIOUS.test(plainText(name).trim()) ? habitMeasures(name)[0] : undefined;
}

/**
 * Ajoute des mesures déjà réglées à celles proposées : la valeur choisie remplace
 * la valeur par défaut de la même unité, une unité inconnue s'ajoute à la suite.
 */
export function withMeasures(proposed: readonly Measure[], chosen: readonly Measure[]): Measure[] {
  const all = [...proposed];
  for (const m of chosen) {
    const at = all.findIndex((x) => x.unit === m.unit);
    if (at === -1) all.push(m);
    else all[at] = m;
  }
  return all;
}

/** Unités proposées sous « Autre ». */
export const OTHER_HABIT_MEASURES: readonly Measure[] = [
  minutes(10), count('fois', 3), count('L', 2), count('verres', 8), count('pages', 20),
  count('km', 5), count('pas', 10000), count('kcal', 2000), seconds(30),
];

/* ── Objectifs ── */

export interface GoalMeasure {
  unit: string;
  /** On part évidemment de zéro (des livres à lire) ; un poids ou une dette, non. */
  fromZero?: true;
}

const zero = (unit: string): GoalMeasure => ({ unit, fromZero: true });

const GOAL_MEASURES: readonly [words: RegExp, measures: readonly GoalMeasure[]][] = [
  [/\b(?:rembourser|dettes?|credit|(?:mon|le|un) pret)\b/, [{ unit: '€' }]],
  [/\b(?:economiser|economies|epargner|epargne|argent)\b/, [zero('€')]],
  [/\b(?:poids|maigrir|mincir|grossir|peser|kilos?)\b/, [{ unit: 'kg' }]],
  [/\b(?:lire|lecture|livres?|romans?)\b/, [zero('livres'), zero('pages')]],
  [/\b(?:courir|course|footing|jogging|marathon|velo|marcher|marche|randonnee)\b/, [zero('km')]],
  [/\b(?:boire|bois)\b.*\beau\b|^eau$|\bhydratation\b|\b[ms].hydrater\b/, [zero('L'), zero('verres')]],
];

export function goalMeasures(title: string): readonly GoalMeasure[] {
  const text = plainText(title);
  return GOAL_MEASURES.find(([words]) => words.test(text))?.[1] ?? [];
}

export const OTHER_GOAL_UNITS: readonly string[] = ['kg', '€', 'km', 'livres', 'pages', '%'];

/* ── Affichage et réglage ── */

const UNIT_NAMES: Record<string, string> = {
  L: 'litres', cl: 'centilitres', ml: 'millilitres', min: 'minutes', s: 'secondes',
};
export const unitName = (unit: string) => UNIT_NAMES[unit] ?? unit;
/** Unités qui disent la même grandeur : ce qu'il en faut pour une unité de base. */
const SAME_KIND: readonly Record<string, number>[] = [
  { s: 1, seconde: 1, min: 60, minute: 60, h: 3600, heure: 3600 },
  { ml: 1, cl: 10, l: 1000, litre: 1000 },
  { m: 1, metre: 1, km: 1000, kilometre: 1000 },
  { g: 1, gramme: 1, kg: 1000, kilo: 1000 },
];

/** Par combien multiplier une quantité en `from` pour l'avoir en `to` ; `null` si l'une ne
 *  se compte pas dans l'autre. « livre » et « livres » sont la même unité. */
export function unitFactor(from: string, to: string): number | null {
  const plain = (unit: string) => {
    const text = plainText(unit).trim();
    return text.length > 2 ? text.replace(/s$/, '') : text;
  };
  const [a, b] = [plain(from), plain(to)];
  if (a === b) return a === '' ? null : 1;
  const kind = SAME_KIND.find((k) => k[a] !== undefined && k[b] !== undefined);
  return kind ? kind[a]! / kind[b]! : null;
}

/** « En litres », « En pages ». */
export const measureLabel = (unit: string) => (unit === 'fois' ? 'En nombre de fois' : `En ${unitName(unit)}`);

const STEPS: Record<string, number> = {
  L: 0.5, cl: 25, ml: 250, min: 5, s: 10, pages: 5, pas: 1000, mots: 50, kcal: 100,
  longueurs: 5, pompes: 5, squats: 5, abdos: 5,
};

/** Valeur suivante sous − et +, ou `null` si elle tomberait à zéro. */
export function stepTarget(value: number, unit: string, direction: 1 | -1): number | null {
  const step = STEPS[unit] ?? 1;
  // Près de zéro on avance plus finement : de 5 pages on doit pouvoir passer à 4.
  const near = direction === 1 ? value < step : value <= step;
  const by = !near ? step : step >= 5 ? step / 5 : step < 1 ? step / 2 : step;
  const next = Math.round((value + direction * by) * 100) / 100;
  return next > 0 ? next : null;
}
