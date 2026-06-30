import { parseISO } from 'date-fns';
import type { Habit, HabitLog, EarnedBadge } from '../db/types.ts';
import type { IconName } from '../components/ui/Icon.tsx';
import { describeFrequency } from './frequency.ts';
import { badgeById } from './badges.ts';

/**
 * PHASE 2 — fil d'activité (pur). Fusionne check-ins et badges débloqués,
 * trié du plus récent au plus ancien.
 * NB : les HabitLog n'ont qu'une date (jour), pas d'heure précise ; seuls les
 * badges portent un horodatage complet (`earnedAt`).
 */

export interface ActivityItem {
  key: string;
  kind: 'completion' | 'badge';
  icon: IconName;
  /** Couleur de l'icône. */
  color: string;
  /** Mise en avant visuelle (badges). */
  accent: boolean;
  title: string;
  meta: string;
  /** Timestamp ms pour le tri. */
  ts: number;
  /** ISO source pour le formatage d'étiquette (jour seul pour les check-ins). */
  iso: string;
  hasTime: boolean;
}

const ACCENT = '#7C8BFF';

export function buildActivityFeed(
  habits: Habit[],
  logs: HabitLog[],
  badges: EarnedBadge[],
  limit = 40,
): ActivityItem[] {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const items: ActivityItem[] = [];

  for (const log of logs) {
    const habit = byId.get(log.habitId);
    if (!habit) continue;
    // `createdAt` (instant exact) si présent, sinon repli sur le jour (logs anciens).
    const hasTime = Boolean(log.createdAt);
    const iso = log.createdAt ?? log.date;
    items.push({
      key: `c-${log.id}`,
      kind: 'completion',
      icon: habit.icon as IconName,
      color: habit.color,
      accent: false,
      title: `${habit.name} complétée`,
      meta: describeFrequency(habit.frequency),
      ts: hasTime ? new Date(iso).getTime() : parseISO(log.date).getTime(),
      iso,
      hasTime,
    });
  }

  for (const badge of badges) {
    const def = badgeById(badge.badgeType);
    if (!def) continue;
    const habit = badge.habitId ? byId.get(badge.habitId) : undefined;
    items.push({
      key: `b-${badge.id}`,
      kind: 'badge',
      icon: 'award',
      color: ACCENT,
      accent: true,
      title: `Badge débloqué — ${def.sub}`,
      meta: habit ? habit.name : 'Toutes habitudes',
      ts: new Date(badge.earnedAt).getTime(),
      iso: badge.earnedAt,
      hasTime: true,
    });
  }

  items.sort((a, b) => b.ts - a.ts);
  return items.slice(0, limit);
}
