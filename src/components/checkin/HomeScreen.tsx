import { useEffect, useMemo, useRef, useState } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';
import {
  useActiveHabits,
  useArchivedHabits,
  unarchiveHabit,
  deleteHabit,
  reorderHabits,
  startTimer,
  pauseTimer,
  resumeTimer,
  stopTimer,
  cancelTimer,
} from '../../hooks/useHabits.ts';
import { subDays } from 'date-fns';
import {
  useAllLogs,
  groupLogsByHabit,
  addQuantityValue,
  setNote,
  toggleChecklistItem,
} from '../../hooks/useHabitLogs.ts';
import { useProfile } from '../../hooks/useProfile.ts';
import { useToday } from '../../hooks/useToday.ts';
import { getLastBackupAt, getFirstSeenAt } from '../../hooks/useBackup.ts';
import { needsBackupReminder } from '../../lib/backupReminder.ts';
import {
  isHabitDueOn,
  describeFrequency,
  formatTodayLabel,
  greeting,
  dayKey,
  WEEKDAY_INITIALS,
} from '../../lib/frequency.ts';
import type { Weekday } from '../../db/types.ts';
import { scanStreaks, type StreakScan } from '../../lib/streaks.ts';
import { habitSignature } from '../../lib/habitMemo.ts';
import { applySubsetOrder } from '../../lib/habitOrder.ts';
import { moveItem } from '../../lib/dragReorder.ts';
import { useDragReorder } from '../../hooks/useDragReorder.ts';
import { buildWeeklyRecap, shouldShowWeeklyRecap, type WeeklyRecap } from '../../lib/weeklyRecap.ts';
import { getDismissedRecapWeek, dismissRecapForWeek } from '../../hooks/useWeeklyRecap.ts';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import { isDayComplete, formatProgress, progressPct, trackingOf, logsByDate } from '../../lib/tracking.ts';
import { buildYearHeatmap, type Heatmap } from '../../lib/heatmap.ts';
import { tint, cellColor } from '../../lib/color.ts';
import { applyPendingCheckins } from '../../lib/optimisticCheckins.ts';
import { useOptimisticCheckins } from '../../hooks/useOptimisticCheckins.ts';
import { Icon } from '../ui/Icon.tsx';
import { Skeleton } from '../ui/Skeleton.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { onActivateKey } from '../ui/a11y.ts';
import { QuickEntrySheet } from '../habits/QuickEntrySheet.tsx';

type Variant = 'compact' | 'detailed';

/** Semaines visibles dans la mini-grille de `DetailedCard` (largeur auto via
 *  flex — cette constante ne fixe que la densité/l'historique affiché). */
const MINI_WEEKS = 26;

interface HomeScreenProps {
  onOpenHabit: (habit: Habit) => void;
  onOpenSettings: () => void;
}

interface WeekDayCell {
  date: Date;
  key: string;
  /** Initiale du jour (L M M J V S D). */
  label: string;
  due: boolean;
  complete: boolean;
  isToday: boolean;
}

interface HabitMeta {
  done: boolean;
  streak: number;
  /** Gels de série en réserve (cf. lib/streaks). */
  freezes: number;
  /** Mini-grille façon HabitKit (DetailedCard), colorée par `habit.color`. */
  miniHeatmap: Heatmap;
  /** 7 derniers jours (du plus ancien à aujourd'hui), tappables pour corriger
   *  un oubli sans quitter l'accueil (check-in rétroactif, façon Loop/Streaks). */
  week: WeekDayCell[];
  todayLog: HabitLog | undefined;
}

/** Écran « Aujourd'hui » : check-in du jour, validation en un tap. */
export function HomeScreen({ onOpenHabit, onOpenSettings }: HomeScreenProps) {
  const today = useToday();
  const todayKey = dayKey(today);

  const [variant, setVariant] = useState<Variant>('compact');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  /** Saisie rapide ouverte : habitude + jour visé (aujourd'hui ou rétroactif). */
  const [sheet, setSheet] = useState<{ habit: Habit; date: Date } | null>(null);
  const [profile] = useProfile();

  const habits = useActiveHabits();

  /* Historique complet, à dessein : les séries se rejouent chronologiquement et
   * la réserve de gels dépend de TOUT le passé (cf. lib/streaks). Une fenêtre de
   * lecture bornée donnerait des séries fausses — mesuré : 399 j affichés pour
   * une série réelle de 1199 j, le trou étant absorbé par un gel. */
  const dbLogs = useAllLogs();

  // Check-in optimiste : les taps encore en cours d'écriture sont superposés aux
  // logs de la base AVANT tout calcul dérivé — pastille, série, grille et anneau
  // du jour réagissent donc au doigt, sans que rien en aval n'ait à le savoir.
  const checkins = useOptimisticCheckins(dbLogs);
  const logs = useMemo(
    () => (dbLogs ? applyPendingCheckins(dbLogs, checkins.pending, today) : undefined),
    [dbLogs, checkins.pending, today],
  );

  const logsByHabit = useMemo(() => groupLogsByHabit(logs), [logs]);

  /* Résultats des deux calculs lourds, conservés d'un rendu à l'autre et
   * réutilisés tant que la signature de l'habitude n'a pas bougé. Un ref (et non
   * un état) : le cache n'a jamais à provoquer de rendu, il ne fait qu'éviter du
   * travail pendant celui en cours. */
  const lourds = useRef(
    new Map<string, { signature: string; scan: StreakScan; miniHeatmap: Heatmap }>(),
  );

  const meta = useMemo(() => {
    const m = new Map<string, HabitMeta>();
    for (const habit of habits ?? []) {
      const hl = logsByHabit.get(habit.id) ?? [];
      const byDate = logsByDate(hl);

      /* Séries et grille sont les deux calculs lourds (mesurés à 7,58 et 1,22 ms
         par habitude sur ~3 ans d'historique). Cocher UNE habitude les relançait
         pour toutes ; on ne recalcule désormais que celles dont la signature a
         bougé — 0,26 ms pour le vérifier (cf. lib/habitMemo). */
      const signature = habitSignature(habit, hl, todayKey);
      let cache = lourds.current.get(habit.id);
      if (!cache || cache.signature !== signature) {
        cache = {
          signature,
          scan: scanStreaks(habit, hl, today),
          miniHeatmap: buildYearHeatmap(habit, hl, today, MINI_WEEKS),
        };
        lourds.current.set(habit.id, cache);
      }
      const scan = cache.scan;

      const week: WeekDayCell[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = subDays(today, i);
        const key = dayKey(d);
        week.push({
          date: d,
          key,
          label: WEEKDAY_INITIALS[d.getDay() as Weekday],
          due: isHabitDueOn(habit.frequency, d),
          complete: isDayComplete(habit, byDate.get(key)),
          isToday: i === 0,
        });
      }
      m.set(habit.id, {
        done: isDayComplete(habit, byDate.get(todayKey)),
        streak: scan.current,
        freezes: scan.freezes,
        miniHeatmap: cache.miniHeatmap,
        week,
        todayLog: byDate.get(todayKey),
      });
    }
    // Une habitude supprimée ne doit pas garder son entrée indéfiniment.
    for (const id of lourds.current.keys()) if (!m.has(id)) lourds.current.delete(id);
    return m;
  }, [habits, logsByHabit, todayKey, today]);

  // Catégories réellement utilisées (le filtre n'apparaît qu'à partir de deux).
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const h of habits ?? []) if (h.category) set.add(h.category);
    return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [habits]);

  const dueToday = useMemo(
    () => habits?.filter((h) => isHabitDueOn(h.frequency, today)),
    [habits, today],
  );

  // Liste affichée : filtrée par catégorie. L'anneau de progression, lui, reste
  // global — le score du jour ne change pas selon le filtre actif.
  const visibleToday = useMemo(
    () => dueToday?.filter((h) => categoryFilter === null || h.category === categoryFilter),
    [dueToday, categoryFilter],
  );

  /* ── Réorganisation par glisser-déposer, directement sur la liste ──
   * Le geste vit dans `useDragReorder` (mesure des emplacements, seuils souris /
   * appui long) ; il ne connaît que l'ordre AFFICHÉ. Celui-ci étant un
   * sous-ensemble (habitudes du jour + filtre de catégorie), `applySubsetOrder`
   * reporte le nouvel ordre sur la liste complète — les habitudes non affichées
   * gardent leur place. */
  const habitsRef = useRef(habits);
  habitsRef.current = habits;

  const visibleIds = useMemo(() => (visibleToday ?? []).map((h) => h.id), [visibleToday]);
  const {
    onPointerDown: onCardPointerDown,
    drag,
    order: dragOrder,
    isAfterDrag,
    reset: resetDragOrder,
  } = useDragReorder(visibleIds, (nextIds) => {
    const fullIds = (habitsRef.current ?? []).map((h) => h.id);
    void reorderHabits(applySubsetOrder(fullIds, nextIds));
  });

  /** Réorganisation au clavier : le glisser-déposer est inaccessible sans
   *  pointeur, Alt+↑/↓ sur une carte focalisée offre le même résultat. */
  function moveByKeyboard(e: React.KeyboardEvent, habitId: string) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const ids = (displayed ?? []).map((h) => h.id);
    const from = ids.indexOf(habitId);
    const to = from + (e.key === 'ArrowUp' ? -1 : 1);
    if (from === -1 || to < 0 || to >= ids.length) return;
    e.preventDefault();
    const fullIds = (habitsRef.current ?? []).map((h) => h.id);
    void reorderHabits(applySubsetOrder(fullIds, moveItem(ids, from, to)));
  }

  const displayed = useMemo(() => {
    if (!visibleToday || !dragOrder) return visibleToday;
    const byId = new Map(visibleToday.map((h) => [h.id, h]));
    return dragOrder.flatMap((id) => byId.get(id) ?? []);
  }, [visibleToday, dragOrder]);

  // L'ordre local du glissé ne survit pas aux changements de liste — y compris
  // celui provoqué par sa propre persistance (aucun flicker : même ordre).
  // `resetDragOrder` est stable : l'effet ne se rejoue que sur la liste.
  useEffect(() => {
    resetDragOrder();
  }, [habits, categoryFilter, resetDragOrder]);

  const doneCount = dueToday?.filter((h) => meta.get(h.id)?.done).length ?? 0;
  const total = dueToday?.length ?? 0;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const loading = dueToday === undefined || logs === undefined;

  // Rappel seulement s'il y a des données à perdre (au moins une habitude).
  const backupReminder = useMemo(
    () => (habits?.length ?? 0) > 0 && needsBackupReminder(getLastBackupAt(), getFirstSeenAt(), today),
    [habits, today],
  );

  const badges = useEarnedBadges();
  const [dismissedWeek, setDismissedWeek] = useState<string | null>(getDismissedRecapWeek);
  const recap = useMemo(
    () => buildWeeklyRecap(habits ?? [], logs ?? [], badges ?? [], today),
    [habits, logs, badges, today],
  );

  /** BOOLEAN : bascule instantanée. QUANTITY : ouvre la saisie (valeur/chrono).
   *  `date` permet le check-in rétroactif depuis la rangée des 7 jours. */
  function handlePrimaryAction(habit: Habit, date: Date = today) {
    if (trackingOf(habit).type === 'BOOLEAN') {
      // État visé lu sur les logs déjà corrigés des attentes : deux taps rapides
      // s'enchaînent correctement au lieu de repartir de la base.
      const key = dayKey(date);
      const done = isDayComplete(habit, logsByHabit.get(habit.id)?.find((l) => l.date === key));
      checkins.toggle(habit.id, date, !done);
    } else {
      setSheet({ habit, date });
    }
  }

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-3.5 pt-6 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-xs uppercase tracking-[0.14em] text-faint">
              {formatTodayLabel(today)}
            </div>
            <h1 className="mt-0.5 font-display text-2xl font-semibold tracking-tight text-ink">
              {greeting(today)}
              {profile?.firstName && <>, {profile.firstName}</>}
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onOpenSettings}
              aria-label="Réglages"
              className="flex h-9 w-9 items-center justify-center rounded-full text-faint hover:text-muted"
            >
              <Icon name="settings" size={18} stroke={1.7} />
            </button>
            <ProgressRing pct={pct} done={doneCount} total={total} />
          </div>
        </div>

        <div className="mt-4 inline-flex rounded-full border border-line bg-surface p-1">
          <SegToggle label="Compact" active={variant === 'compact'} onClick={() => setVariant('compact')} />
          <SegToggle label="Détaillé" active={variant === 'detailed'} onClick={() => setVariant('detailed')} />
        </div>

        {categories.length >= 2 && (
          <div className="scrollarea -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5">
            <CategoryChip label="Toutes" active={categoryFilter === null} onClick={() => setCategoryFilter(null)} />
            {categories.map((c) => (
              <CategoryChip
                key={c}
                label={c}
                active={categoryFilter === c}
                onClick={() => setCategoryFilter(categoryFilter === c ? null : c)}
              />
            ))}
          </div>
        )}
      </header>

      <div className="flex flex-col gap-3 px-5 pb-7 pt-4">
        {checkins.error && (
          <div className="flex items-center gap-3 rounded-card border border-[#E0709A]/40 bg-[#E0709A]/10 px-4 py-3">
            <Icon name="x" size={17} stroke={1.9} className="shrink-0 text-[#E0709A]" />
            <span className="text-sm leading-snug text-ink">{checkins.error}</span>
            <button
              onClick={checkins.dismissError}
              aria-label="Masquer l’erreur"
              className="ml-auto shrink-0 text-faint hover:text-muted"
            >
              <Icon name="x" size={15} stroke={1.8} />
            </button>
          </div>
        )}

        {backupReminder && (
          <button
            onClick={onOpenSettings}
            className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 text-left"
          >
            <Icon name="archive" size={17} stroke={1.7} className="shrink-0 text-accent" />
            <span className="text-sm leading-snug text-muted">
              Pense à exporter une sauvegarde — tes données ne vivent que sur cet appareil.
            </span>
            <Icon name="chevronRight" size={16} stroke={1.8} className="ml-auto shrink-0 text-faint" />
          </button>
        )}

        {!loading && total > 0 && doneCount === total && (
          <div className="flex items-center gap-3 rounded-card border border-accent/40 bg-accent/10 px-4 py-3">
            <Icon name="sparkles" size={17} stroke={1.7} className="shrink-0 text-accent" />
            <span className="text-sm leading-snug text-ink">
              Journée parfaite — tout est validé. Reviens demain !
            </span>
          </div>
        )}

        {shouldShowWeeklyRecap(recap, dismissedWeek) && (
          <RecapCard
            recap={recap}
            onDismiss={() => {
              dismissRecapForWeek(recap.weekKey);
              setDismissedWeek(recap.weekKey);
            }}
          />
        )}

        {loading ? (
          <HabitListSkeleton />
        ) : dueToday.length === 0 ? (
          <EmptyToday hasHabits={(habits?.length ?? 0) > 0} />
        ) : displayed!.length === 0 ? (
          <p className="py-10 text-center text-sm text-faint">
            Rien dans cette catégorie aujourd’hui.
          </p>
        ) : (
          // Écran large : les cartes détaillées (hautes, denses) se répartissent en
          // colonnes ; les lignes compactes restent empilées, elles se lisent très
          // bien pleine largeur. `auto-rows-fr` égalise les hauteurs de ligne — le
          // glisser-déposer s'appuie sur des emplacements de taille uniforme.
          <div
            className={`${
              variant === 'detailed'
                ? 'grid gap-3 md:auto-rows-fr md:grid-cols-2 xl:grid-cols-3'
                : 'flex flex-col gap-3'
            }${drag ? ' select-none' : ''}`}
          >
            {displayed!.map((habit) => {
              const m = meta.get(habit.id)!;
              const isDragged = drag?.id === habit.id;
              return (
                <div
                  key={habit.id}
                  onPointerDown={(e) => onCardPointerDown(e, habit.id)}
                  onClickCapture={(e) => {
                    if (isAfterDrag()) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  onKeyDown={(e) => moveByKeyboard(e, habit.id)}
                  aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                  className={
                    isDragged
                      ? 'relative z-10 select-none rounded-card shadow-[0_12px_30px_rgba(0,0,0,.5)] ring-1 ring-accent/70'
                      : undefined
                  }
                  style={
                    isDragged
                      ? {
                          transform: `translate(${drag!.dx}px, ${drag!.dy}px) scale(1.02)`,
                          touchAction: 'none',
                        }
                      : undefined
                  }
                >
                  {variant === 'compact' ? (
                    <CompactRow
                      habit={habit}
                      meta={m}
                      onToggle={() => handlePrimaryAction(habit)}
                      onOpen={() => onOpenHabit(habit)}
                    />
                  ) : (
                    <DetailedCard
                      habit={habit}
                      meta={m}
                      onToggle={() => handlePrimaryAction(habit)}
                      onToggleDay={(date) => handlePrimaryAction(habit, date)}
                      onOpen={() => onOpenHabit(habit)}
                      onOpenNote={() => setSheet({ habit, date: today })}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {(displayed?.length ?? 0) >= 2 && (
          <p className="text-center text-xs text-faint">
            Glisse une carte pour réorganiser — appui long au doigt, Alt + ↑/↓ au clavier.
          </p>
        )}

        <ArchivedSection />
      </div>

      {sheet && (
        <QuickEntrySheet
          habit={sheet.habit}
          todayLog={logsByHabit
            .get(sheet.habit.id)
            ?.find((l) => l.date === dayKey(sheet.date))}
          forDate={sheet.date}
          actions={{
            addQuantityValue: (amount, note) =>
              addQuantityValue(sheet.habit.id, sheet.date, amount, note),
            setNote: (note) => setNote(sheet.habit.id, sheet.date, note),
            startTimer: () => startTimer(sheet.habit.id),
            pauseTimer: () => pauseTimer(sheet.habit.id),
            resumeTimer: () => resumeTimer(sheet.habit.id),
            stopTimer: (note) => stopTimer(sheet.habit.id, note),
            cancelTimer: () => cancelTimer(sheet.habit.id),
            toggleChecklistItem: (itemId) =>
              toggleChecklistItem(sheet.habit.id, sheet.date, itemId),
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}

/* ──────────────────────────── sous-composants ──────────────────────────── */

function ProgressRing({ pct, done, total }: { pct: number; done: number; total: number }) {
  return (
    <div
      className="flex h-12 w-12 items-center justify-center rounded-full"
      style={{ background: `conic-gradient(var(--color-accent) ${pct}%, var(--color-line) 0)` }}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-frame font-mono text-xs font-medium text-ink">
        {done}/{total}
      </div>
    </div>
  );
}

/** Filtre par catégorie (n'apparaît qu'avec ≥ 2 catégories utilisées). */
function CategoryChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
        active ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  );
}

function SegToggle({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-4 py-2 text-xs font-medium transition-colors ${
        active ? 'bg-ink text-frame' : 'text-muted'
      }`}
    >
      {label}
    </button>
  );
}

function IconChip({ habit, size }: { habit: Habit; size: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-xl"
      style={{ width: size, height: size, background: tint(habit.color), color: habit.color }}
    >
      <Icon name={habit.icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

/** Catégorie de l'habitude, en pastille — teintée par `habit.color` (même
 *  couple tint/couleur que `IconChip`) : pas de mapping séparé catégorie →
 *  couleur, la couleur reste celle choisie sur l'habitude elle-même. */
function CategoryPill({ habit }: { habit: Habit }) {
  if (!habit.category) return null;
  return (
    <span
      className="shrink-0 truncate rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ background: tint(habit.color), color: habit.color }}
    >
      {habit.category}
    </span>
  );
}

function ToggleCircle({
  done,
  size,
  isQuantity,
  pct,
  onClick,
}: {
  done: boolean;
  size: number;
  /** Suivi à progression (QUANTITY ou CHECKLIST) : l'anneau remplace la
   *  pastille vide, et le tap ouvre la saisie au lieu de basculer l'état. */
  isQuantity: boolean;
  /** Progression du jour (0-100, cf. `progressPct`) — ignoré hors progression. */
  pct: number;
  onClick: () => void;
}) {
  return (
    // Zone de 44 px (recommandation Apple HIG, et WCAG 2.5.5 niveau AAA) autour
    // d'une pastille qui garde sa taille dessinée : c'est le geste le plus répété
    // de l'app, il doit pardonner un doigt approximatif.
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-pressed={done}
      aria-label={done ? 'Modifier la saisie' : isQuantity ? 'Ajouter une valeur' : 'Valider'}
      // `-mr-1.5` : la zone de 44 px déborde dans le remplissage de la rangée
      // plutôt que d'y prendre de la largeur. Rien ne se trouve à droite, donc
      // aucun risque de tap sur une commande voisine — et la colonne de texte
      // retrouve les pixels que l'agrandissement lui avait pris.
      className="-mr-1.5 flex h-11 w-11 shrink-0 items-center justify-center"
    >
      {done ? (
        <span
          className="flex items-center justify-center rounded-full bg-accent text-frame [animation:pop_.28s_ease]"
          style={{ width: size, height: size }}
        >
          <Icon name="check" size={Math.round(size * 0.52)} stroke={2.5} />
        </span>
      ) : isQuantity ? (
        // Anneau qui se remplit avec la valeur du jour, plutôt qu'un simple
        // contour vide — la progression se lit sans ouvrir la saisie.
        <span
          className="flex items-center justify-center rounded-full"
          style={{
            width: size,
            height: size,
            background: `conic-gradient(var(--color-accent) ${pct}%, var(--color-ring-empty) 0)`,
          }}
        >
          <span
            className="flex items-center justify-center rounded-full bg-surface text-muted"
            style={{ width: size - 6, height: size - 6 }}
          >
            <Icon name="plus" size={Math.round(size * 0.5)} stroke={2} />
          </span>
        </span>
      ) : (
        <span
          className="block rounded-full border-2 border-ring-empty"
          style={{ width: size, height: size }}
        />
      )}
    </button>
  );
}

/** Bilan de la semaine écoulée, masquable pour la semaine (cf. lib/weeklyRecap).
 *  Bandeau une ligne, même gabarit que le rappel de sauvegarde ci-dessus
 *  (pastille + texte), pour que les deux encarts d'info se lisent comme une
 *  seule famille plutôt que comme deux styles de carte différents. */
function RecapCard({ recap, onDismiss }: { recap: WeeklyRecap; onDismiss: () => void }) {
  const delta = recap.deltaPct;
  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-surface px-[15px] py-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
        <Icon name="barChart" size={15} stroke={1.7} />
      </span>
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-muted">
        <span className="font-medium text-ink">Semaine dernière</span>
        {' — '}
        <span className="font-mono font-medium text-ink">{recap.pct} %</span>
        {delta !== null && delta !== 0 && (
          <span className={delta > 0 ? 'text-accent' : 'text-faint'}>
            {' · '}
            {delta > 0 ? '+' : ''}
            {delta} pts vs semaine d’avant
          </span>
        )}
        {recap.bestHabit && (
          <>
            {' · Top : '}
            {recap.bestHabit.name} ({recap.bestHabit.pct} %)
          </>
        )}
        {recap.badgesEarned > 0 && (
          <>
            {' · '}
            {recap.badgesEarned} badge{recap.badgesEarned > 1 ? 's' : ''}
          </>
        )}
      </p>
      <button
        onClick={onDismiss}
        aria-label="Masquer le récap de la semaine"
        className="ml-auto shrink-0 text-faint hover:text-muted"
      >
        <Icon name="x" size={15} stroke={1.8} />
      </button>
    </div>
  );
}

function StreakPill({ streak }: { streak: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-accent/15 py-1 pl-1.5 pr-2.5 text-accent">
      <Icon name="flame" size={12} stroke={1.9} />
      <span className="font-mono text-xs font-medium">{streak} j</span>
    </span>
  );
}

/** Gels de série en réserve (gagnés tous les 7 jours de série, cf. lib/streaks). */
function FreezePill({ count }: { count: number }) {
  return (
    <span
      title={count === 1 ? '1 gel de série en réserve' : `${count} gels de série en réserve`}
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 py-1 pl-1.5 pr-2 text-muted"
    >
      <Icon name="snowflake" size={12} stroke={1.9} />
      <span className="font-mono text-xs font-medium">{count}</span>
    </span>
  );
}

/** Bouton discret « note » — n'apparaît que si un log existe déjà pour aujourd'hui.
 *
 *  Le crayon reste dessiné en 14 px : c'est une action secondaire, elle ne doit
 *  pas peser autant que la validation. Mais la ZONE tappable fait 40 px — à
 *  14×14 le bouton échouait au critère WCAG 2.2 AA 2.5.8 (24×24 minimum), et
 *  l'exception d'espacement ne le sauvait pas puisqu'il jouxte la pastille de
 *  validation. Agrandir la cible sans grossir le dessin : c'est tout le principe. */
function NoteButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label="Ajouter une note"
      /* 40 px de zone cliquable pour une icône de 14. L'exception d'espacement
         de WCAG 2.5.8 ne peut pas s'appliquer ici — la carte entière est
         elle-même une cible (`role="button"`) et contient ce bouton, donc une
         voisine est toujours à distance nulle. Seule la taille réelle le rend
         conforme, et 40 px dépasse largement le minimum AA de 24. */
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-faint hover:text-muted"
    >
      <Icon name="pen" size={14} stroke={1.7} />
    </button>
  );
}

function CompactRow({
  habit,
  meta,
  onToggle,
  onOpen,
}: {
  habit: Habit;
  meta: HabitMeta;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const tracking = trackingOf(habit);
  // QUANTITY et CHECKLIST partagent le meme traitement ici : un anneau qui se
  // remplit, et un tap qui ouvre la saisie plutot que de basculer l'etat.
  const isQuantity = tracking.type === 'QUANTITY' || tracking.type === 'CHECKLIST';
  const pct = progressPct(tracking, meta.todayLog?.value);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={onActivateKey(onOpen)}
      className="flex cursor-pointer items-center gap-3.5 rounded-card border border-line bg-surface px-4 py-3"
    >
      <IconChip habit={habit} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-base font-medium text-ink">{habit.name}</span>
          <CategoryPill habit={habit} />
        </div>
        {/* Ligne de méta tenue sur UNE ligne : les pastilles gardent leur largeur
            (`shrink-0`), seul le texte de droite cède et se tronque. Sans ça, la
            commande de validation rogne la colonne au point de faire passer
            « Tous les jours » sur trois lignes — les rangées deviennent alors
            inégales et la liste illisible. */}
        <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
          {isQuantity ? (
            <>
              {meta.streak > 0 && <StreakPill streak={meta.streak} />}
              {meta.freezes > 0 && <FreezePill count={meta.freezes} />}
              {/* Barre de progression plutôt que la fréquence : sur un suivi
                  chiffré ou à étapes, c'est l'avancement du jour qui se lit. */}
              <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, background: habit.color }}
                />
              </div>
              <span className="shrink-0 font-mono text-xs text-muted">
                {formatProgress(habit, meta.todayLog?.value ?? 0)}
              </span>
            </>
          ) : (
            <>
              {meta.streak > 0 ? (
                <StreakPill streak={meta.streak} />
              ) : (
                <span className="shrink-0 text-xs text-faint">Aucune série</span>
              )}
              {meta.freezes > 0 && <FreezePill count={meta.freezes} />}
              <span className="shrink-0 text-xs text-faint">·</span>
              <span className="truncate text-xs text-faint">{describeFrequency(habit.frequency)}</span>
            </>
          )}
        </div>
      </div>
      {/* Pas de bouton « note » ici, à la différence de la carte détaillée.
          Une rangée compacte de 375 px n'a pas la largeur pour deux commandes :
          avec les zones tappables conformes (40 et 44 px), la colonne de texte
          tombait à « Tous les jo… ». La vue compacte sert la densité et la
          validation en un tap ; la note reste accessible dans la vue détaillée
          et sur la fiche de l'habitude, à un tap sur la rangée. */}
      <ToggleCircle done={meta.done} size={32} isQuantity={isQuantity} pct={pct} onClick={onToggle} />
    </div>
  );
}

function DetailedCard({
  habit,
  meta,
  onToggle,
  onToggleDay,
  onOpen,
  onOpenNote,
}: {
  habit: Habit;
  meta: HabitMeta;
  onToggle: () => void;
  /** Check-in rétroactif depuis la rangée des 7 derniers jours. */
  onToggleDay: (date: Date) => void;
  onOpen: () => void;
  onOpenNote: () => void;
}) {
  const tracking = trackingOf(habit);
  // QUANTITY et CHECKLIST partagent le meme traitement ici : un anneau qui se
  // remplit, et un tap qui ouvre la saisie plutot que de basculer l'etat.
  const isQuantity = tracking.type === 'QUANTITY' || tracking.type === 'CHECKLIST';
  const pct = progressPct(tracking, meta.todayLog?.value);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={onActivateKey(onOpen)}
      className="flex cursor-pointer flex-col gap-3 rounded-card border border-line bg-surface px-4 pb-4 pt-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <IconChip habit={habit} size={44} />
          <div className="min-w-0">
            <div className="truncate text-base font-medium text-ink">{habit.name}</div>
            {/* La pastille de catégorie prend la place de la fréquence : la
                rangée des 7 jours plus bas montre déjà le rythme attendu, le
                texte serait redondant. Repli sur la fréquence si l'habitude
                n'a pas de catégorie, pour ne rien perdre. */}
            <div className="mt-1">
              {habit.category ? (
                <CategoryPill habit={habit} />
              ) : (
                <span className="text-xs text-faint">{describeFrequency(habit.frequency)}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          {!isQuantity && meta.done && <NoteButton onClick={onOpenNote} />}
          <ToggleCircle done={meta.done} size={34} isQuantity={isQuantity} pct={pct} onClick={onToggle} />
        </div>
      </div>

      <div className="flex items-baseline justify-between">
        {meta.streak > 0 ? (
          <div className="flex items-baseline gap-1.5">
            <Icon name="flame" size={16} stroke={1.9} color="#7C8BFF" className="self-center" />
            <span className="font-mono text-2xl font-medium leading-none text-accent">
              {meta.streak}
            </span>
            <span className="text-xs text-muted">jours de suite</span>
            {meta.freezes > 0 && (
              <span className="self-center">
                <FreezePill count={meta.freezes} />
              </span>
            )}
          </div>
        ) : (
          <span className="text-sm text-faint">Commence aujourd’hui</span>
        )}
        {isQuantity && meta.todayLog?.value && (
          <span className="font-mono text-xs text-muted">{formatProgress(habit, meta.todayLog.value)}</span>
        )}
      </div>

      <WeekRow habit={habit} week={meta.week} onToggleDay={onToggleDay} />

      <MiniHeatGrid habit={habit} heatmap={meta.miniHeatmap} />
    </div>
  );
}

/** Rangée des 7 derniers jours, tappable (check-in rétroactif, façon Loop /
 *  Streaks) : cercle plein = jour complet, contour = dû mais manqué, atténué =
 *  jour non prévu par la fréquence (reste tappable — un extra compte au total). */
function WeekRow({
  habit,
  week,
  onToggleDay,
}: {
  habit: Habit;
  week: WeekDayCell[];
  onToggleDay: (date: Date) => void;
}) {
  return (
    <div className="flex justify-between">
      {week.map((day) => (
        <button
          key={day.key}
          onClick={(e) => {
            e.stopPropagation();
            onToggleDay(day.date);
          }}
          aria-label={`${day.complete ? 'Modifier' : 'Compléter'} ${
            day.isToday ? 'aujourd’hui' : `le ${day.key}`
          }`}
          aria-pressed={day.complete}
          className="flex flex-col items-center gap-1"
        >
          <span
            className={`font-mono text-2xs uppercase ${day.isToday ? 'text-ink' : 'text-faint'}`}
          >
            {day.label}
          </span>
          <span
            className="flex h-7 w-7 items-center justify-center rounded-full border transition-colors"
            style={
              day.complete
                ? { background: habit.color, borderColor: habit.color, color: '#0F1115' }
                : {
                    background: 'transparent',
                    borderColor: day.isToday ? habit.color : 'var(--color-line)',
                    opacity: day.due ? 1 : 0.35,
                  }
            }
          >
            {day.complete && <Icon name="check" size={13} stroke={2.6} />}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Bandeau pleine largeur, façon HabitKit : chaque semaine occupe une part égale
 *  (flex-1) de la largeur de la carte, donc `MINI_WEEKS` peut changer sans jamais
 *  provoquer de scroll horizontal — seule la densité des cellules varie. */
function MiniHeatGrid({ habit, heatmap }: { habit: Habit; heatmap: Heatmap }) {
  return (
    <div className="flex gap-0.5">
      {heatmap.weeks.map((week) => (
        <div key={week.key} className="flex flex-1 flex-col gap-0.5">
          {week.days.map((cell) => (
            <span
              key={cell.key}
              className="h-2 w-full rounded-[2px]"
              style={{ background: cellColor(habit, cell) }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ── Squelette de premier chargement ──
 * Affiché tant que Dexie n'a pas resservi habitudes et logs. Il reprend la
 * structure exacte de `CompactRow` (bordure, rayon, hauteurs) pour que l'arrivée
 * des données ne déplace rien — mesuré : 79 px de part et d'autre.
 * Toujours en vue Compact : `variant` démarre là, et `useLiveQuery` conserve ses
 * données lors des relectures — la liste ne repasse donc jamais par « vide »
 * une fois chargée. */
function HabitListSkeleton() {
  return (
    <div role="status" aria-label="Chargement des habitudes" className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex items-center gap-3.5 rounded-card border border-line bg-surface px-4 py-3"
        >
          <Skeleton className="h-10 w-10 rounded-chip" />
          {/* 24 + 6 + 24 = 54 px, la hauteur exacte du bloc nom + série depuis le
              passage à l'échelle typographique (nom en `text-base`, ligne de méta
              en `text-xs` dans des pastilles). Ces trois nombres doivent suivre
              `CompactRow` : c'est ce qui empêche la liste de sauter à l'arrivée
              des données. */}
          <div className="min-w-0 flex-1">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="mt-1.5 h-6 w-2/3" />
          </div>
          <Skeleton className="h-8 w-8 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function EmptyToday({ hasHabits }: { hasHabits: boolean }) {
  return (
    <div className="rounded-card border border-dashed border-line py-12 text-center text-sm text-faint">
      {hasHabits ? 'Rien de prévu aujourd’hui. 🎉' : 'Aucune habitude. Touche + pour commencer.'}
    </div>
  );
}

function ArchivedSection() {
  const archived = useArchivedHabits();
  const [open, setOpen] = useState(false);
  /** Habitude visée par la suppression définitive, en attente de confirmation. */
  const [toDelete, setToDelete] = useState<Habit | null>(null);

  if (!archived || archived.length === 0) return null;

  return (
    <div className="mt-2 flex flex-col gap-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 self-start text-xs font-medium text-faint hover:text-muted"
      >
        <Icon name="archive" size={14} />
        Archivées ({archived.length}) {open ? '▾' : '▸'}
      </button>
      {open &&
        archived.map((habit) => (
          <div
            key={habit.id}
            className="flex items-center gap-3.5 rounded-card border border-line bg-surface/60 px-4 py-3 opacity-70"
          >
            <IconChip habit={habit} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink">{habit.name}</div>
              <div className="mt-0.5 text-xs text-faint">{describeFrequency(habit.frequency)}</div>
            </div>
            <button
              onClick={() => void unarchiveHabit(habit.id)}
              className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
            >
              Restaurer
            </button>
            <button
              onClick={() => setToDelete(habit)}
              aria-label={`Supprimer définitivement ${habit.name}`}
              className="shrink-0 text-faint hover:text-[#E0709A]"
            >
              <Icon name="trash" size={15} stroke={1.7} />
            </button>
          </div>
        ))}

      {toDelete && (
        <ConfirmDialog
          title={`Supprimer « ${toDelete.name} » ?`}
          message="L’habitude disparaît définitivement de l’application. Ses check-ins et ses badges sont conservés : ils resteront dans tes statistiques passées et tes sauvegardes, mais ne seront plus rattachés à une habitude."
          confirmLabel="Supprimer"
          destructive
          onConfirm={() => {
            const id = toDelete.id;
            setToDelete(null);
            void deleteHabit(id);
          }}
          onCancel={() => setToDelete(null)}
        />
      )}
    </div>
  );
}
