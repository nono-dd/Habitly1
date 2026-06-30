import { useMemo } from 'react';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import { BADGE_CATALOG, BADGE_GROUPS, type BadgeDef } from '../../lib/badges.ts';
import { Icon } from '../ui/Icon.tsx';

const NEW_WINDOW_MS = 1000 * 60 * 60 * 48; // « New » pendant 48 h

/** Écran Réussites (Phase 2) : catalogue de badges avec état débloqué / verrouillé. */
export function BadgesScreen() {
  const earned = useEarnedBadges();

  const { unlockedTypes, recentTypes } = useMemo(() => {
    const unlocked = new Set<string>();
    const recent = new Set<string>();
    const now = Date.now();
    for (const b of earned ?? []) {
      unlocked.add(b.badgeType);
      if (now - new Date(b.earnedAt).getTime() <= NEW_WINDOW_MS) recent.add(b.badgeType);
    }
    return { unlockedTypes: unlocked, recentTypes: recent };
  }, [earned]);

  const unlockedCount = BADGE_CATALOG.filter((b) => unlockedTypes.has(b.id)).length;

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-4 pt-6 backdrop-blur-xl">
        <h1 className="font-display text-[25px] font-semibold tracking-tight text-ink">Réussites</h1>
        <div className="mt-0.5 text-[13px] text-muted">
          {unlockedCount} badges sur {BADGE_CATALOG.length} débloqués
        </div>
      </header>

      <div className="px-[18px] pb-7 pt-5">
        {BADGE_GROUPS.map((group) => {
          const items = BADGE_CATALOG.filter((b) => b.group === group);
          if (items.length === 0) return null;
          return (
            <section key={group} className="mb-6">
              <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
                {group}
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {items.map((badge) => (
                  <BadgeCard
                    key={badge.id}
                    badge={badge}
                    unlocked={unlockedTypes.has(badge.id)}
                    isNew={recentTypes.has(badge.id)}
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
  unlocked,
  isNew,
}: {
  badge: BadgeDef;
  unlocked: boolean;
  isNew: boolean;
}) {
  return (
    <div
      className="relative flex flex-col items-center gap-2 rounded-2xl border bg-surface px-2 pb-[13px] pt-4"
      style={{
        borderColor: isNew ? 'var(--color-accent)' : 'var(--color-line)',
        opacity: unlocked ? 1 : 0.42,
        animation: isNew ? 'glow 2.4s ease-in-out infinite' : 'none',
      }}
    >
      {isNew && (
        <span className="absolute right-[7px] top-[7px] rounded-full bg-accent px-[5px] py-[2px] font-mono text-[8px] uppercase tracking-[0.08em] text-frame">
          New
        </span>
      )}
      <span
        className="flex h-[46px] w-[46px] items-center justify-center rounded-[14px]"
        style={{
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
    </div>
  );
}
