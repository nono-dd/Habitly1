import { useMemo } from 'react';
import { parseISO, isToday, isYesterday, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { useAllLogs } from '../../hooks/useHabitLogs.ts';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import { buildActivityFeed, type ActivityItem } from '../../lib/activity.ts';
import { Icon } from '../ui/Icon.tsx';

/** Écran Activité (Phase 2) : historique des check-ins et badges débloqués. */
export function ActivityScreen() {
  const habits = useAllHabits();
  const logs = useAllLogs();
  const badges = useEarnedBadges();

  const feed = useMemo(() => {
    if (!habits || !logs || !badges) return undefined;
    return buildActivityFeed(habits, logs, badges);
  }, [habits, logs, badges]);

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-4 pt-6 backdrop-blur-xl">
        <h1 className="font-display text-[25px] font-semibold tracking-tight text-ink">Activité</h1>
        <div className="mt-0.5 text-[13px] text-muted">Ton historique de check-ins et badges</div>
      </header>

      <div className="relative px-5 pb-7 pt-[18px]">
        {feed && feed.length > 0 && (
          <div className="absolute bottom-[26px] left-[39px] top-[26px] w-px bg-line" />
        )}
        {!feed ? (
          <p className="py-10 text-center text-sm text-faint">Chargement…</p>
        ) : feed.length === 0 ? (
          <p className="py-16 text-center text-sm text-faint">
            Rien encore. Valide une habitude pour démarrer ton fil.
          </p>
        ) : (
          feed.map((item) => <ActivityRow key={item.key} item={item} />)
        )}
      </div>
    </div>
  );
}

function relativeLabel(item: ActivityItem): string {
  const d = parseISO(item.iso);
  let day: string;
  if (isToday(d)) day = 'Aujourd’hui';
  else if (isYesterday(d)) day = 'Hier';
  else day = format(d, 'EEE d MMM', { locale: fr });
  return item.hasTime ? `${day} · ${format(d, 'HH:mm')}` : day;
}

function ActivityRow({ item }: { item: ActivityItem }) {
  return (
    <div className="relative flex gap-3.5 py-[9px]">
      <span
        className="z-[1] flex h-10 w-10 shrink-0 items-center justify-center rounded-full border"
        style={{
          background: item.accent ? 'rgba(124,139,255,.16)' : '#20242C',
          borderColor: item.accent ? 'rgba(124,139,255,.4)' : 'var(--color-line)',
          color: item.color,
        }}
      >
        <Icon name={item.icon} size={18} stroke={1.7} />
      </span>
      <div className="min-w-0 flex-1 pt-px">
        <div className="text-sm font-medium leading-snug text-ink">{item.title}</div>
        <div className="mt-0.5 text-[12.5px] text-muted">{item.meta}</div>
        <div className="mt-1 font-mono text-[11px] text-faint">{relativeLabel(item)}</div>
      </div>
    </div>
  );
}
