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

const NEW_WINDOW_MS = 1000 * 60 * 60 * 48; // « New » pendant 48 h

type Filter = 'all' | 'unlocked' | 'locked';

interface BadgeProgress {
  value: number;
  target: number;
}

/** Écran Réussites (Phase 2) : catalogue de badges avec état débloqué /
 *  verrouillé, date d'obtention, et progression vers les prochains badges. */
export function BadgesScreen() {
  const earned = useEarnedBadges();
  const habits = useActiveHabits();
  const logs = useAllLogs();
  const today = useToday();
  const [filter, setFilter] = useState<Filter>('all');

  const { unlockedTypes, recentTypes, earnedAtByType } = useMemo(() => {
    const unlocked = new Set<string>();
    const recent = new Set<string>();
    const earnedAt = new Map<string, string>();
    const now = Date.now();
    for (const b of earned ?? []) {
      unlocked.add(b.badgeType);
      if (now - new Date(b.earnedAt).getTime() <= NEW_WINDOW_MS) recent.add(b.badgeType);
      // Première obtention (un badge par-habitude peut être gagné plusieurs fois).
      const prev = earnedAt.get(b.badgeType);
      if (!prev || b.earnedAt < prev) earnedAt.set(b.badgeType, b.earnedAt);
    }
    return { unlockedTypes: unlocked, recentTypes: recent, earnedAtByType: earnedAt };
  }, [earned]);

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

  const unlockedCount = BADGE_CATALOG.filter((b) => unlockedTypes.has(b.id)).length;
  const overallPct = Math.round((unlockedCount / BADGE_CATALOG.length) * 100);

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-4 pt-6 backdrop-blur-xl">
        <h1 className="font-display text-[25px] font-semibold tracking-tight text-ink">Réussites</h1>
        <div className="mt-0.5 text-[13px] text-muted">
          {unlockedCount} badges sur {BADGE_CATALOG.length} débloqués
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-500"
            style={{ width: `${overallPct}%` }}
          />
        </div>
        <div className="mt-3 inline-flex rounded-full border border-line bg-surface p-[3px]">
          <FilterChip label="Tous" active={filter === 'all'} onClick={() => setFilter('all')} />
          <FilterChip
            label="Débloqués"
            active={filter === 'unlocked'}
            onClick={() => setFilter('unlocked')}
          />
          <FilterChip
            label="À venir"
            active={filter === 'locked'}
            onClick={() => setFilter('locked')}
          />
        </div>
      </header>

      <div className="px-[18px] pb-7 pt-5">
        {BADGE_GROUPS.map((group) => {
          const items = BADGE_CATALOG.filter((b) => {
            if (b.group !== group) return false;
            const unlocked = unlockedTypes.has(b.id);
            return filter === 'all' || (filter === 'unlocked') === unlocked;
          });
          if (items.length === 0) return null;
          return (
            <section key={group} className="mb-6">
              <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                {group}
              </div>
              <div className="grid grid-cols-3 gap-2.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {items.map((badge) => (
                  <BadgeCard
                    key={badge.id}
                    badge={badge}
                    unlocked={unlockedTypes.has(badge.id)}
                    isNew={recentTypes.has(badge.id)}
                    earnedAt={earnedAtByType.get(badge.id)}
                    progress={unlockedTypes.has(badge.id) ? null : progressFor(badge)}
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

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
        active ? 'bg-ink text-frame' : 'text-muted'
      }`}
    >
      {label}
    </button>
  );
}

function BadgeCard({
  badge,
  unlocked,
  isNew,
  earnedAt,
  progress,
}: {
  badge: BadgeDef;
  unlocked: boolean;
  isNew: boolean;
  /** ISO de la première obtention, si débloqué. */
  earnedAt: string | undefined;
  /** Progression vers le badge, seulement s'il est verrouillé et mesurable. */
  progress: BadgeProgress | null;
}) {
  const pct = progress ? Math.min(100, Math.round((progress.value / progress.target) * 100)) : 0;
  return (
    <div
      className="relative flex flex-col items-center gap-2 rounded-2xl border bg-surface px-2 pb-[13px] pt-4"
      style={{
        borderColor: isNew ? 'var(--color-accent)' : 'var(--color-line)',
        opacity: unlocked ? 1 : 0.55,
        animation: isNew ? 'glow 2.4s ease-in-out infinite' : 'none',
      }}
    >
      {isNew && (
        <span className="absolute right-[7px] top-[7px] rounded-full bg-accent px-[5px] py-[2px] font-mono text-[8px] uppercase tracking-[0.08em] text-frame">
          New
        </span>
      )}
      {/* Écusson façon médaille (hexagone, plutôt que la pastille arrondie
          générique) : les badges sont une récompense, pas un simple réglage —
          la forme le distingue au premier coup d'œil dans la grille. */}
      <span
        className="flex h-[50px] w-[50px] items-center justify-center"
        style={{
          clipPath: 'polygon(25% 3%, 75% 3%, 100% 50%, 75% 97%, 25% 97%, 0% 50%)',
          background: unlocked ? 'rgba(124,139,255,.14)' : '#22252D',
          color: unlocked ? 'var(--color-accent)' : '#5A5E68',
        }}
      >
        <Icon name={unlocked ? badge.icon : 'lock'} size={22} color={unlocked ? '#7C8BFF' : '#5A5E68'} />
      </span>
      <div
        className="text-center text-[12.5px] font-semibold leading-tight"
        style={{ color: unlocked ? 'var(--color-ink)' : 'var(--color-faint)' }}
      >
        {badge.title}
      </div>
      <div className="text-center text-[10.5px] leading-[1.25] text-faint">{badge.sub}</div>
      {unlocked && earnedAt && (
        <div className="font-mono text-[9px] text-faint">
          {format(parseISO(earnedAt), 'd MMM yyyy', { locale: fr })}
        </div>
      )}
      {!unlocked && progress && progress.value > 0 && (
        <div className="w-full px-1">
          <div className="h-1 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-accent/70" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-1 text-center font-mono text-[9px] text-faint">
            {progress.value}/{progress.target}
          </div>
        </div>
      )}
    </div>
  );
}
