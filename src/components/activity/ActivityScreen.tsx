import { useMemo, useState } from 'react';
import { parseISO, subDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { useAllLogs } from '../../hooks/useHabitLogs.ts';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import { useToday } from '../../hooks/useToday.ts';
import { buildActivityFeed, type ActivityItem } from '../../lib/activity.ts';
import { dayKey } from '../../lib/frequency.ts';
import { Icon } from '../ui/Icon.tsx';

type Filter = 'all' | 'completion' | 'badge';

/** Événements chargés par page (fil d'activité). */
const PAGE_SIZE = 60;

/** Écran Activité (Phase 2) : historique des check-ins et badges débloqués,
 *  regroupé par jour, filtrable par type d'événement. */
export function ActivityScreen() {
  const habits = useAllHabits();
  const logs = useAllLogs();
  const badges = useEarnedBadges();
  const today = useToday();
  const [filter, setFilter] = useState<Filter>('all');
  /** Fil paginé : l'historique peut compter des milliers d'événements, tous les
   *  monter d'un coup coûte autant en calcul qu'en nœuds DOM. */
  const [limit, setLimit] = useState(PAGE_SIZE);

  // Le filtre part AVEC la requête : filtrer la page déjà découpée ne chercherait
  // que dans les `limit` événements les plus récents, et « Badges » paraîtrait
  // vide dès que les check-ins récents saturent la page.
  const { feed, hasMore } = useMemo(() => {
    if (!habits || !logs || !badges) return { feed: undefined, hasMore: false };
    // Un élément de plus que demandé : sa présence dit s'il reste du passé à charger.
    const page = buildActivityFeed(
      habits,
      logs,
      badges,
      limit + 1,
      filter === 'all' ? undefined : filter,
    );
    return { feed: page.slice(0, limit), hasMore: page.length > limit };
  }, [habits, logs, badges, limit, filter]);

  /** Regroupement GLOBAL par jour métier (pas par runs contigus du feed trié) :
   *  un check-in rétroactif est saisi aujourd'hui (ts récent) mais appartient à
   *  un jour passé — il doit rejoindre le groupe de ce jour-là, pas couper
   *  « Aujourd'hui » en deux. */
  const groups = useMemo(() => {
    if (!feed) return undefined;
    const byDay = new Map<string, ActivityItem[]>();
    for (const item of feed) {
      const arr = byDay.get(item.day);
      if (arr) arr.push(item);
      else byDay.set(item.day, [item]);
    }
    return [...byDay.entries()]
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([day, items]) => ({ day, items }));
  }, [feed]);

  /** Changer de filtre repart de la première page : la profondeur atteinte sur
   *  une nature d'événement n'a pas de sens pour une autre. */
  function changeFilter(next: Filter) {
    setFilter(next);
    setLimit(PAGE_SIZE);
  }

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-4 pt-6 backdrop-blur-xl">
        <h1 className="font-display text-[25px] font-semibold tracking-tight text-ink">Activité</h1>
        <div className="mt-0.5 text-[13px] text-muted">Ton historique de check-ins et badges</div>
        <div className="mt-3 inline-flex rounded-full border border-line bg-surface p-[3px]">
          <FilterChip label="Tout" active={filter === 'all'} onClick={() => changeFilter('all')} />
          <FilterChip
            label="Check-ins"
            active={filter === 'completion'}
            onClick={() => changeFilter('completion')}
          />
          <FilterChip
            label="Badges"
            active={filter === 'badge'}
            onClick={() => changeFilter('badge')}
          />
        </div>
      </header>

      <div className="px-5 pb-7 pt-[18px]">
        {!groups ? (
          <p className="py-10 text-center text-sm text-faint">Chargement…</p>
        ) : groups.length === 0 ? (
          <p className="py-16 text-center text-sm text-faint">
            {filter === 'badge'
              ? 'Aucun badge débloqué pour l’instant.'
              : 'Rien encore. Valide une habitude pour démarrer ton fil.'}
          </p>
        ) : (
          <>
            {groups.map((group) => (
              <section key={group.day} className="mb-2">
                <div className="mb-1 flex items-baseline gap-2 pt-2">
                  <span className="text-[13px] font-semibold text-ink">{dayLabel(group.day, today)}</span>
                  <span className="font-mono text-[10.5px] text-faint">
                    {group.items.length} événement{group.items.length > 1 ? 's' : ''}
                  </span>
                </div>
                <div className="relative">
                  <div className="absolute bottom-[9px] left-[19px] top-[9px] w-px bg-line" />
                  {group.items.map((item) => (
                    <ActivityRow key={item.key} item={item} />
                  ))}
                </div>
              </section>
            ))}

            {hasMore ? (
              <button
                onClick={() => setLimit((l) => l + PAGE_SIZE)}
                className="mt-3 w-full rounded-xl border border-dashed border-line py-3 text-sm font-medium text-muted hover:text-ink"
              >
                Charger plus
              </button>
            ) : (
              <p className="mt-4 text-center text-[11px] text-faint">C’est le début de ton fil.</p>
            )}
          </>
        )}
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

/** Étiquette de groupe : Aujourd'hui / Hier / « mer. 1 juil. ». Comparée à
 *  `today` (la date de `useToday`), jamais à l'horloge système directement —
 *  sinon l'app restée ouverte à cheval sur minuit garderait un groupe étiqueté
 *  « Aujourd'hui » alors que le jour a changé. */
function dayLabel(day: string, today: Date): string {
  if (day === dayKey(today)) return 'Aujourd’hui';
  if (day === dayKey(subDays(today, 1))) return 'Hier';
  return format(parseISO(day), 'EEEE d MMMM', { locale: fr });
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
        {item.note && (
          <div className="mt-1.5 rounded-lg border-l-2 border-line bg-surface px-2.5 py-1.5 text-[12px] italic leading-relaxed text-muted">
            {item.note}
          </div>
        )}
        {item.hasTime && (
          <div className="mt-1 font-mono text-[11px] text-faint">
            {format(parseISO(item.iso), 'HH:mm')}
          </div>
        )}
      </div>
    </div>
  );
}
