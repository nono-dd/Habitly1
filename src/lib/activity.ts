import { parseISO } from 'date-fns';
import type { Habit, HabitLog, EarnedBadge } from '../db/types.ts';
import type { IconName } from '../components/ui/Icon.tsx';
import { getCurrentStreak, streakUnit, historicalResult } from './streaks.ts';
import { dayKey } from './frequency.ts';
import { hasProgress, formatValue, formatProgress, trackingOf } from './tracking.ts';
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

/** Nature d'un événement du fil. */
export type ActivityKind = 'completion' | 'badge';

export interface ActivityItem {
  key: string;
  kind: ActivityKind;
  icon: IconName;
  /** Couleur de l'habitude concernée ; `null` sans habitude (badge global). */
  color: string | null;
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

function streakLabel(habit: Habit, n: number): string {
  return `Série de ${n} ${streakUnit(habit, n)}`;
}

export function buildActivityFeed(
  habits: Habit[],
  logs: HabitLog[],
  badges: EarnedBadge[],
  limit = 40,
  /**
   * Ne retenir qu'une nature d'événement. Le filtre s'applique AVANT le tri et
   * la découpe : filtrer la page déjà découpée ne chercherait que dans les
   * `limit` événements les plus récents — « Badges » y paraîtrait vide alors que
   * l'historique en contient. Écarter une nature évite en prime de construire
   * les éléments correspondants.
   */
  kind?: ActivityKind,
): ActivityItem[] {
  const byId = new Map(habits.map((h) => [h.id, h]));
  const logsByHabit = new Map<string, HabitLog[]>();
  for (const log of logs) {
    const arr = logsByHabit.get(log.habitId);
    if (arr) arr.push(log);
    else logsByHabit.set(log.habitId, [log]);
  }

  /* Les check-ins sont d'abord décrits SANS leur `meta` : celui-ci demande un scan
   * de série par élément (coût proportionnel à l'historique de l'habitude), et
   * seuls les `limit` éléments les plus récents seront affichés. Calculer les
   * autres serait du travail jeté — mesuré à ~20 s sur 3 600 logs. */
  const items: ActivityItem[] = [];
  const differes: { item: ActivityItem; habit: Habit; log: HabitLog }[] = [];

  for (const log of kind === 'badge' ? [] : logs) {
    const habit = byId.get(log.habitId);
    if (!habit) continue;
    // `createdAt` (instant exact) si présent, sinon repli sur le jour (logs anciens).
    const hasTime = Boolean(log.createdAt);
    const iso = log.createdAt ?? log.date;
    const tracking = trackingOf(habit);

    /* CHECKLIST : on annonce l'avancement (« 2 / 3 étapes »), jamais un simple
       « complétée » — un jour à 2 étapes sur 3 ne l'est pas, et le fil dirait
       le contraire de la série et de la heatmap pour la même journée. */
    const noteOnly = !hasProgress(log) && Boolean(log.note);
    const title = noteOnly
      ? habit.name
      : tracking.type === 'QUANTITY'
        ? `${habit.name} — ${formatValue(habit, log.value ?? 0)}`
        : tracking.type === 'CHECKLIST'
          ? `${habit.name} — ${formatProgress(habit, log.value ?? 0)}`
          : `${habit.name} complétée`;

    const item: ActivityItem = {
      key: `c-${log.id}`,
      kind: 'completion',
      icon: habit.icon as IconName,
      color: habit.color,
      title,
      meta: '', // rempli après la découpe, cf. plus bas
      ts: hasTime ? new Date(iso).getTime() : parseISO(log.date).getTime(),
      iso,
      hasTime,
      day: log.date,
      ...(log.note ? { note: log.note } : {}),
    };
    items.push(item);
    // « 0 sur 20 pages » n'est pas ce qu'on a voulu dire en écrivant une note.
    if (noteOnly) item.meta = 'Note';
    else differes.push({ item, habit, log });
  }

  for (const badge of kind === 'completion' ? [] : badges) {
    const def = badgeById(badge.badgeType);
    if (!def) continue;
    const habit = badge.habitId ? byId.get(badge.habitId) : undefined;
    // Trois cas distincts : badge global (sans `habitId`), badge d'une habitude
    // vivante, ou badge d'une habitude supprimée — les badges survivent à la
    // suppression (append-only, cf. CLAUDE.md), les afficher « Toutes habitudes »
    // serait faux.
    const meta = habit ? habit.name : badge.habitId ? 'Habitude supprimée' : 'Toutes habitudes';
    items.push({
      key: `b-${badge.id}`,
      kind: 'badge',
      icon: 'award',
      color: habit?.color ?? null,
      title: `Badge débloqué — ${def.sub}`,
      meta,
      ts: new Date(badge.earnedAt).getTime(),
      iso: badge.earnedAt,
      hasTime: true,
      // Jour LOCAL (pas un slice de l'ISO UTC : autour de minuit ils divergent).
      day: dayKey(new Date(badge.earnedAt)),
    });
  }

  items.sort((a, b) => b.ts - a.ts);
  const page = items.slice(0, limit);

  // `meta` des seuls check-ins retenus : série du jour si le jour compte
  // vraiment, progression sinon (une série non validée n'a rien à annoncer).
  const retenus = new Set(page);
  for (const { item, habit, log } of differes) {
    if (!retenus.has(item)) continue;
    const verdict = historicalResult(habit, log);
    item.meta = verdict === null ? 'Historique incomplet' : verdict
      ? streakLabel(habit, getCurrentStreak(habit, logsByHabit.get(log.habitId)!, parseISO(log.date)))
      : formatProgress(habit, log.value ?? 0);
  }

  return page;
}
