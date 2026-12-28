import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { useAllLogs } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { getHabitStats } from '../../lib/streaks.ts';
import { BADGE_CATALOG, BADGE_GROUPS, type BadgeDef } from '../../lib/badges.ts';
import { Icon } from '../ui/Icon.tsx';
import { Waiting } from '../ui/Waiting.tsx';
import { PageHeader, ProgressBar, Segmented, pageWidth } from '../ui/kit.tsx';

const NEW_WINDOW_MS = 1000 * 60 * 60 * 48; // « Nouveau » pendant 48 h

type Filter = 'all' | 'unlocked' | 'locked';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'unlocked', label: 'Débloqués' },
  { value: 'locked', label: 'À venir' },
];

interface BadgeProgress {
  value: number;
  target: number;
}

/** Écran Réussites (Phase 2) : catalogue de badges avec état débloqué /
 *  verrouillé, date d'obtention, et progression vers les prochains badges. */
export function BadgesScreen({ onBack }: { onBack?: () => void }) {
  const earned = useEarnedBadges();
  const habits = useActiveHabits();
  const logs = useAllLogs();
  const today = useToday();
  const [filter, setFilter] = useState<Filter>('all');

  const { recentTypes, earnedAtByType, colorByType } = useMemo(() => {
    const recent = new Set<string>();
    const earnedAt = new Map<string, string>();
    const colors = new Map<string, string>();
    const habitColor = new Map((habits ?? []).map((h) => [h.id, h.color]));
    const now = Date.now();
    for (const b of earned ?? []) {
      if (now - new Date(b.earnedAt).getTime() <= NEW_WINDOW_MS) recent.add(b.badgeType);
      // Première obtention (un badge par-habitude peut être gagné plusieurs
      // fois) : c'est elle qui donne sa date et sa couleur au badge.
      const prev = earnedAt.get(b.badgeType);
      if (prev && b.earnedAt >= prev) continue;
      earnedAt.set(b.badgeType, b.earnedAt);
      const color = b.habitId && habitColor.get(b.habitId);
      if (color) colors.set(b.badgeType, color);
      else colors.delete(b.badgeType);
    }
    return { recentTypes: recent, earnedAtByType: earnedAt, colorByType: colors };
  }, [earned, habits]);

  /** Meilleurs compteurs actuels, pour la progression des badges verrouillés :
   *  la MEILLEURE série en cours et le MEILLEUR cumul parmi les habitudes. */
  const { maxStreak, maxTotal, activeCount } = useMemo(() => {
    if (!habits || !logs) return { maxStreak: 0, maxTotal: 0, activeCount: 0 };
    const byHabit = new Map<string, typeof logs>();
    for (const log of logs) {
      const arr = byHabit.get(log.habitId);
      if (arr) arr.push(log);
      else byHabit.set(log.habitId, [log]);
    }
    let maxStreak = 0;
    let maxTotal = 0;
    for (const habit of habits) {
      // `today` explicite, jamais l'horloge système : sinon la progression
      // affichée ici se calcule sur une date différente du reste de l'écran
      // (cf. `useToday`), et un écran ouvert à cheval sur minuit se contredit.
      const stats = getHabitStats(habit, byHabit.get(habit.id) ?? [], today);
      if (stats.current > maxStreak) maxStreak = stats.current;
      if (stats.total > maxTotal) maxTotal = stats.total;
    }
    return { maxStreak, maxTotal, activeCount: habits.length };
  }, [habits, logs, today]);

  /** Progression vers un badge verrouillé, `null` quand elle n'a pas de sens
   *  (badge « Reprise » : on ne progresse pas vers une pause). */
  function progressFor(badge: BadgeDef): BadgeProgress | null {
    const streakMatch = /^streak_(\d+)$/.exec(badge.id);
    if (streakMatch) return { value: maxStreak, target: Number(streakMatch[1]) };
    const totalMatch = /^total_(\d+)$/.exec(badge.id);
    if (totalMatch) return { value: maxTotal, target: Number(totalMatch[1]) };
    if (badge.id === 'multi_habit') return { value: activeCount, target: 3 };
    return null;
  }

  const ready = earned !== undefined && habits !== undefined && logs !== undefined;
  const unlockedCount = BADGE_CATALOG.filter((b) => earnedAtByType.has(b.id)).length;

  return (
    <div>
      <PageHeader
        {...(onBack ? { onBack } : {})}
        title="Réussites"
        // Pas de « 0 badge » le temps de lire la base.
        subtitle={ready ? `${unlockedCount} badges sur ${BADGE_CATALOG.length} débloqués` : '\u00a0'}
      >
        <Segmented label="Filtrer les réussites" className="w-full max-w-[420px] md:w-[340px]" options={FILTERS} value={filter} onChange={setFilter} />
      </PageHeader>

      <div className={`${pageWidth} pb-8`}>
      {!ready ? <Waiting /> : BADGE_GROUPS.map((group) => {
        const items = BADGE_CATALOG.filter(
          (b) =>
            b.group === group &&
            (filter === 'all' || (filter === 'unlocked') === earnedAtByType.has(b.id)),
        );
        if (items.length === 0) return null;
        return (
          <section key={group} className="mt-7">
            <h2 className="mb-3 text-lg font-extrabold tracking-tight text-ink">{group}</h2>
            <div className="grid grid-cols-2 gap-2 min-[400px]:grid-cols-3 md:grid-cols-[repeat(auto-fill,minmax(148px,1fr))] md:gap-3 2xl:grid-cols-[repeat(auto-fill,minmax(176px,1fr))]">
              {items.map((badge) => (
                <BadgeCard
                  key={badge.id}
                  badge={badge}
                  color={colorByType.get(badge.id) ?? null}
                  isNew={recentTypes.has(badge.id)}
                  earnedAt={earnedAtByType.get(badge.id)}
                  progress={progressFor(badge)}
                />
              ))}
            </div>
          </section>
        );
      })}
      </div>
    </div>
  );
}

function BadgeCard({
  badge,
  color,
  isNew,
  earnedAt,
  progress,
}: {
  badge: BadgeDef;
  /** Couleur de l'habitude qui l'a gagné ; `null` pour un badge global. */
  color: string | null;
  isNew: boolean;
  /** ISO de la première obtention ; absent = pas encore débloqué. */
  earnedAt: string | undefined;
  /** Progression vers le badge, seulement s'il est verrouillé et mesurable. */
  progress: BadgeProgress | null;
}) {
  const unlocked = earnedAt !== undefined;
  // Plafonnée : la meilleure série peut dépasser le palier d'un badge gagné
  // autrefois par une autre habitude, « 45/3 » n'aurait aucun sens.
  const value = progress ? Math.min(progress.value, progress.target) : 0;
  return (
    <div className="flex flex-col items-center rounded-card bg-surface px-2.5 pb-4 pt-5 text-center">
      <span
        className={`flex h-16 w-16 items-center justify-center rounded-card ${
          !unlocked
            ? 'border-2 border-dashed border-control text-faint'
            : color
              ? 'text-on-color'
              : 'bg-ink text-frame'
        }`}
        style={unlocked && color ? { background: color } : undefined}
      >
        <Icon name={badge.icon} size={30} stroke={1.8} />
      </span>
      <h3 className="mt-3 text-sm font-bold leading-tight text-ink">{badge.title}</h3>
      <p className="mt-1 text-xs leading-snug text-muted">{badge.sub}</p>
      <div className="mt-auto w-full pt-2.5 text-xs text-muted">
        {unlocked ? (
          isNew ? (
            <span className="rounded-full bg-ink px-2 py-0.5 font-semibold text-frame">Nouveau</span>
          ) : (
            format(parseISO(earnedAt), 'd MMM yyyy', { locale: fr })
          )
        ) : (
          progress && (
            <>
              <ProgressBar pct={(value / progress.target) * 100} />
              <div className="mt-1.5 font-semibold">
                {value}/{progress.target}
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
