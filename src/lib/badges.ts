import type { IconName } from '../components/ui/Icon.tsx';
import { plural } from './tracking.ts';

/**
 * PHASE 2 — catalogue & moteur de badges (cf. docs/streak-badges-spec.md).
 * Les badges gagnés sont append-only ; l'évaluation est idempotente et teste
 * toutes les règles (un check-in peut en débloquer plusieurs d'un coup).
 */

/* ── Seuils calibrés (toute modification se fait ICI, pas en dur ailleurs) ── */
export const STREAK_THRESHOLDS = [3, 7, 14, 30, 60, 100, 180, 365] as const; // jours
export const TOTAL_THRESHOLDS = [1, 10, 50, 100, 250, 500, 1000] as const; // complétions
export const COMEBACK_MISSED_DAYS = 3; // jours attendus manqués avant « reprise »
export const MULTI_HABIT_THRESHOLD = 3; // un seul palier, volontairement

export type BadgeScope = 'habit' | 'global';

export interface BadgeContext {
  currentStreak: number;
  totalCompletions: number;
  missedExpectedDays: number;
  activeHabitsCount: number;
}

export interface BadgeDef {
  id: string;
  scope: BadgeScope;
  /** Section d'affichage (écran Réussites). */
  group: 'Séries' | 'Cumul' | 'Spéciaux';
  title: string;
  sub: string;
  icon: IconName;
  condition: (ctx: BadgeContext) => boolean;
}

/** Catalogue généré par .map() sur les seuils : ajouter/retirer un palier = 1 ligne. */
export const BADGE_CATALOG: BadgeDef[] = [
  ...STREAK_THRESHOLDS.map<BadgeDef>((n) => ({
    id: `streak_${n}`,
    scope: 'habit',
    group: 'Séries',
    title: `${n} jours`,
    sub: `Série de ${n} jours`,
    icon: 'flame',
    condition: (ctx) => ctx.currentStreak >= n,
  })),
  ...TOTAL_THRESHOLDS.map<BadgeDef>((n) => ({
    id: `total_${n}`,
    scope: 'habit',
    group: 'Cumul',
    title: `${n}`,
    sub: plural(n, 'complétion'),
    icon: 'target',
    condition: (ctx) => ctx.totalCompletions >= n,
  })),
  {
    id: 'comeback',
    scope: 'habit',
    group: 'Spéciaux',
    title: 'Reprise',
    sub: 'Repris après une pause',
    icon: 'repeat',
    condition: (ctx) => ctx.missedExpectedDays >= COMEBACK_MISSED_DAYS,
  },
  {
    id: 'multi_habit',
    scope: 'global',
    group: 'Spéciaux',
    title: 'Trio',
    sub: '3 habitudes actives',
    icon: 'layers',
    condition: (ctx) => ctx.activeHabitsCount >= MULTI_HABIT_THRESHOLD,
  },
];

export const HABIT_BADGES = BADGE_CATALOG.filter((b) => b.scope === 'habit');
export const GLOBAL_BADGES = BADGE_CATALOG.filter((b) => b.scope === 'global');

/** Ordre des sections à l'affichage. */
export const BADGE_GROUPS: BadgeDef['group'][] = ['Séries', 'Cumul', 'Spéciaux'];

/**
 * Évalue un ensemble de badges et renvoie les ids nouvellement débloqués.
 * Append-only + idempotent : ignore ceux déjà acquis ; teste toutes les règles.
 */
export function evaluateBadges(
  defs: BadgeDef[],
  ctx: BadgeContext,
  alreadyEarned: ReadonlySet<string>,
): string[] {
  const newly: string[] = [];
  for (const def of defs) {
    if (alreadyEarned.has(def.id)) continue;
    if (def.condition(ctx)) newly.push(def.id);
  }
  return newly;
}

/**
 * « Badge gagné avec Lecture : série de 7 jours. » Remplir un oubli peut en débloquer
 * plusieurs d'un coup : on nomme le plus haut de chaque sorte, on compte les autres.
 */
export function describeNewBadges(ids: readonly string[], habitName?: string): string {
  const defs = ids.flatMap((id) => badgeById(id) ?? []);
  const named = defs
    .filter((d, i) => !defs.slice(i + 1).some((later) => later.group === d.group && d.group !== 'Spéciaux'))
    .slice(0, 2)
    .map((d) => d.sub.charAt(0).toLowerCase() + d.sub.slice(1));
  const others = defs.length - named.length;
  if (others > 0) named.push(plural(others, 'autre'));
  const list = named.length > 1 ? `${named.slice(0, -1).join(', ')} et ${named.at(-1)}` : named[0];
  return `${defs.length > 1 ? `${defs.length} badges gagnés` : 'Badge gagné'}${habitName ? ` avec ${habitName}` : ''} : ${list}.`;
}

export function badgeById(id: string): BadgeDef | undefined {
  return BADGE_CATALOG.find((b) => b.id === id);
}
