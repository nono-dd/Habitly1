import { useMemo, useState } from 'react';
import { parseISO, subDays, format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { useAllLogs } from '../../hooks/useHabitLogs.ts';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import { useToday } from '../../hooks/useToday.ts';
import { buildActivityFeed, type ActivityItem } from '../../lib/activity.ts';
import { dayKey } from '../../lib/frequency.ts';
import { Waiting } from '../ui/Waiting.tsx';
import { Icon } from '../ui/Icon.tsx';
import { PageHeader, Segmented, pageWidth, secondaryButton } from '../ui/kit.tsx';

type Filter = 'all' | 'completion' | 'badge';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tout' },
  { value: 'completion', label: 'Check-ins' },
  { value: 'badge', label: 'Badges' },
];

/** Événements chargés par page (fil d'activité). */
const PAGE_SIZE = 60;

/** Écran Activité (Phase 2) : historique des check-ins et badges débloqués,
 *  regroupé par jour, filtrable par type d'événement. */
export function ActivityScreen({ onBack }: { onBack?: () => void }) {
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
      <PageHeader title="Activité" {...(onBack ? { onBack } : {})}>
        <Segmented label="Filtrer les activités" className="w-full max-w-[420px] md:w-[320px]" options={FILTERS} value={filter} onChange={changeFilter} />
      </PageHeader>

      <div className={`${pageWidth} pb-8 pt-5 md:pt-6`}>
        {!groups ? (
          <Waiting />
        ) : groups.length === 0 ? (
          <p className="py-16 text-center text-base text-muted">
            {filter === 'badge'
              ? 'Aucun badge débloqué pour l’instant.'
              : 'Rien encore. Valide une habitude pour démarrer ton fil.'}
          </p>
        ) : (
          <>
            {groups.map((group) => (
              <section key={group.day} className="mb-3 rounded-card bg-surface px-4 py-3 lg:grid lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-6 lg:px-5 lg:py-4 2xl:grid-cols-[240px_minmax(0,1fr)]">
                <h2 className="text-base font-extrabold tracking-tight text-ink first-letter:uppercase lg:pt-2">
                  {dayLabel(group.day, today)}
                </h2>
                <div>
                  {group.items.map((item) => (
                    <ActivityRow key={item.key} item={item} />
                  ))}
                </div>
              </section>
            ))}

            {hasMore ? (
              <button
                onClick={() => setLimit((l) => l + PAGE_SIZE)}
                className={`${secondaryButton} w-full md:mx-auto md:flex md:w-auto`}
              >
                Charger plus
              </button>
            ) : (
              <p className="mt-4 text-center text-sm text-muted">C’est le début de ton fil.</p>
            )}
          </>
        )}
      </div>
    </div>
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

/** Au téléphone, une fiche sur plusieurs lignes ; sur ordinateur, une ligne de tableau. */
function ActivityRow({ item }: { item: ActivityItem }) {
  return (
    <div className="flex gap-3 py-2.5 lg:items-center lg:py-1.5">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-chip lg:h-9 lg:w-9 ${
          item.color ? 'text-on-color' : 'bg-ink text-frame'
        }`}
        style={item.color ? { background: item.color } : undefined}
      >
        <Icon name={item.icon} size={20} stroke={1.9} />
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,6fr)_48px] lg:items-center lg:gap-x-5">
        <span className="text-base font-semibold leading-snug text-ink">{item.title}</span>
        {item.hasTime && (
          <span className="text-right text-sm text-muted lg:col-start-4 lg:row-start-1">
            {format(parseISO(item.iso), 'HH:mm')}
          </span>
        )}
        <div className="col-span-full text-sm text-muted lg:col-span-1 lg:col-start-2 lg:row-start-1">
          {item.meta}
        </div>
        {item.note && (
          <p className="col-span-full mt-1.5 rounded-chip bg-surface-2 px-3 py-2 text-sm leading-relaxed text-ink lg:col-span-1 lg:col-start-3 lg:row-start-1 lg:mt-0 lg:py-1.5">
            {item.note}
          </p>
        )}
      </div>
    </div>
  );
}
