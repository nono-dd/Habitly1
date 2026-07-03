import { parseISO } from 'date-fns';
import type { Habit, HabitLog, EarnedBadge } from '../db/types.ts';
import type { IconName } from '../components/ui/Icon.tsx';
import { getCurrentStreak } from './streaks.ts';
import { dayKey } from './frequency.ts';
import { isDayComplete, formatValue, formatProgress, trackingOf } from './tracking.ts';
import { badgeById } from './badges.ts';

/**
 * PHASE 2 — fil d'activité (pur). Fusionne check-ins et badges débloqués,
 * trié du plus récent au plus ancien.
 * Le sous-texte d'une complétion est le streak *au moment de ce check-in*
 * (« Série de N jours »), pas la fréquence de l'habitude (cf. design).
 * NB : les anciens HabitLog (avant l'ajout de `createdAt`) n'ont qu'une date
 * (jour), pas d'heure précise ; seuls les badges portent un horodatage complet
 * (`earnedAt`).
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
  /** Jour métier de l'événement (yyyy-MM-dd) — pour le regroupement par jour.
   *  Pour un check-in c'est `log.date` (le jour validé, pas l'instant de saisie :
   *  un rattrapage d'hier doit s'afficher sous « Hier »). */
  day: string;
  /** Note du jour attachée au check-in, si présente. */
  note?: string;
}

const ACCENT = '#7C8BFF';

function streakLabel(n: number): string {
  return `Série de ${n} jour${n > 1 ? 's' : ''}`;
}

export function buildActivityFeed(
  habits: Habit[],
  logs: HabitLog[],
  badges: EarnedBadge[],
  limit = 40,
): ActivityItem[] {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const logsByHabit = new Map<string, HabitLog[]>();
  for (const log of logs) {
    const arr = logsByHabit.get(log.habitId);
    if (arr) arr.push(log);
    else logsByHabit.set(log.habitId, [log]);
  }

  const items: ActivityItem[] = [];

  for (const log of logs) {
    const habit = byId.get(log.habitId);
    if (!habit) continue;
    // `createdAt` (instant exact) si présent, sinon repli sur le jour (logs anciens).
    const hasTime = Boolean(log.createdAt);
    const iso = log.createdAt ?? log.date;
    const tracking = trackingOf(habit);
    const complete = isDayComplete(habit, log);

    const title =
      tracking.type === 'QUANTITY'
        ? `${habit.name} — ${formatValue(habit, log.value ?? 0)}`
        : `${habit.name} complétée`;
    // Le streak n'a de sens que si le jour compte réellement ; sinon on affiche
    // la progression plutôt qu'une série qui n'a pas (encore) été validée.
    const meta = complete
      ? streakLabel(getCurrentStreak(habit, logsByHabit.get(log.habitId)!, parseISO(log.date)))
      : formatProgress(habit, log.value ?? 0);

    items.push({
      key: `c-${log.id}`,
      kind: 'completion',
      icon: habit.icon as IconName,
      color: habit.color,
      accent: false,
      title,
      meta,
      ts: hasTime ? new Date(iso).getTime() : parseISO(log.date).getTime(),
      iso,
      hasTime,
      day: log.date,
      ...(log.note ? { note: log.note } : {}),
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
      // Jour LOCAL (pas un slice de l'ISO UTC : autour de minuit ils divergent).
      day: dayKey(new Date(badge.earnedAt)),
    });
  }

  items.sort((a, b) => b.ts - a.ts);
  return items.slice(0, limit);
}
