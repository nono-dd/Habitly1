import { useEffect, useMemo, useRef, useState } from 'react';
import type { Habit } from '../../db/types.ts';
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
import { format, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  useAllLogs,
  groupLogsByHabit,
  addQuantityValue,
  setQuantityValue,
  setNote,
  toggleChecklistItem,
} from '../../hooks/useHabitLogs.ts';
import { useProfile } from '../../hooks/useProfile.ts';
import { useToday } from '../../hooks/useToday.ts';
import { getLastBackupAt, getFirstSeenAt } from '../../hooks/useBackup.ts';
import { needsBackupReminder } from '../../lib/backupReminder.ts';
import {
  describeFrequency,
  greeting,
  dayKey,
  WEEKDAY_INITIALS,
} from '../../lib/frequency.ts';
import type { Weekday } from '../../db/types.ts';
import {
  describeWeek,
  expectedDays,
  firstCountedDay,
  isOpenDay,
  scanStreaks,
  weekCount,
  streakUnit,
  type StreakScan,
} from '../../lib/streaks.ts';
import { habitSignature } from '../../lib/habitMemo.ts';
import { applySubsetOrder } from '../../lib/habitOrder.ts';
import { moveItem } from '../../lib/dragReorder.ts';
import { useDragReorder } from '../../hooks/useDragReorder.ts';
import { buildWeeklyRecap, shouldShowWeeklyRecap, type WeeklyRecap } from '../../lib/weeklyRecap.ts';
import { getDismissedRecapWeek, dismissRecapForWeek } from '../../hooks/useWeeklyRecap.ts';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import {
  isDayComplete,
  formatProgress,
  trackingOf,
  logsByDate,
  progressPct,
} from '../../lib/tracking.ts';
import { buildYearHeatmap, type Heatmap } from '../../lib/heatmap.ts';
import { cellColor } from '../../lib/color.ts';
import { HABIT_TEMPLATES, type HabitTemplate } from '../../constants/habitTemplates.ts';
import { applyPendingCheckins } from '../../lib/optimisticCheckins.ts';
import { useOptimisticCheckins } from '../../hooks/useOptimisticCheckins.ts';
import { ActionButton, PaintedRow } from '../habits/HabitRow.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import {
  Chip,
  EmptyState,
  HabitTile,
  IconButton,
  PageHeader,
  clickableCard,
  pageWidth,
  primaryButton,
} from '../ui/kit.tsx';
import { WIDE, useMediaQuery } from '../../hooks/useMediaQuery.ts';
import { HabitTableHead, HabitTableRow, TABLE_DAYS } from './HabitTable.tsx';
import { DayCard, OngoingChallenges } from './HomeAside.tsx';
import type { HabitMeta, WeekDayCell, WeekStripDay } from './homeTypes.ts';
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
  /** Création, éventuellement à partir d'un modèle suggéré. */
  onCreate: (template?: HabitTemplate) => void;
}

/**
 * Écran « Aujourd'hui » : check-in en un tap. La semaine en haut est aussi une
 * navigation — toucher un jour l'affiche, pour le consulter ou corriger un oubli.
 */
export function HomeScreen({ onOpenHabit, onOpenSettings, onCreate }: HomeScreenProps) {
  const today = useToday();
  const todayKey = dayKey(today);

  /** Jour affiché, en écart de jours et non en date : à minuit, « hier » reste hier. */
  const [daysAgo, setDaysAgo] = useState(0);
  const selected = useMemo(() => subDays(today, daysAgo), [today, daysAgo]);
  const selectedKey = dayKey(selected);

  /** Dès la tablette, la liste devient un tableau habitudes × jours. */
  const wide = useMediaQuery(WIDE);
  const shownDays = wide ? TABLE_DAYS : 7;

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

      const tracking = trackingOf(habit);
      const first = firstCountedDay(habit, byDate.keys());
      const isExpected = expectedDays(habit, byDate);
      const week: WeekDayCell[] = [];
      for (let i = shownDays - 1; i >= 0; i--) {
        const d = subDays(today, i);
        const key = dayKey(d);
        week.push({
          date: d,
          key,
          label: WEEKDAY_INITIALS[d.getDay() as Weekday],
          due: key >= first && isExpected(d),
          complete: isDayComplete(habit, byDate.get(key)),
          pct: tracking.type === 'BOOLEAN' ? 0 : progressPct(tracking, byDate.get(key)?.value),
          isToday: i === 0,
        });
      }
      const done = isDayComplete(habit, byDate.get(selectedKey));
      const count = weekCount(habit, byDate, selected);
      m.set(habit.id, {
        done,
        optional: !done && count !== null && count.done < count.times,
        streak: scan.current,
        weekLabel: describeWeek(habit, byDate, selected, today),
        miniHeatmap: cache.miniHeatmap,
        week,
        dayLog: byDate.get(selectedKey),
      });
    }
    // Une habitude supprimée ne doit pas garder son entrée indéfiniment.
    for (const id of lourds.current.keys()) if (!m.has(id)) lourds.current.delete(id);
    return m;
  }, [habits, logsByHabit, todayKey, today, selected, selectedKey, shownDays]);

  /** Les derniers jours, habitudes prévues et cases remplies. */
  const strip = useMemo<WeekStripDay[]>(() => {
    const days: WeekStripDay[] = [];
    // Toujours trois semaines : un jour choisi dans le tableau reste valable si
    // la fenêtre rétrécit et que la bande de sept jours prend le relais.
    for (let i = TABLE_DAYS - 1; i >= 0; i--) {
      const date = subDays(today, i);
      days.push({ date, key: dayKey(date), cells: [], listed: [] });
    }
    for (const habit of habits ?? []) {
      const byDate = logsByDate(logsByHabit.get(habit.id) ?? []);
      const first = firstCountedDay(habit, byDate.keys());
      const isExpected = expectedDays(habit, byDate);
      for (const day of days) {
        const log = byDate.get(day.key);
        if (!log && (day.key < first || !isOpenDay(day.date, habit))) continue;
        day.listed.push(habit.id);
        // Attendue ce jour-là, ou saisie en plus : les deux comptent dans la journée.
        if (!log && !isExpected(day.date)) continue;
        day.cells.push({ id: habit.id, color: habit.color, done: isDayComplete(habit, log) });
      }
    }
    return days;
  }, [habits, logsByHabit, today]);

  // Catégories réellement utilisées (le filtre n'apparaît qu'à partir de deux).
  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const h of habits ?? []) if (h.category) set.add(h.category);
    return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [habits]);

  const selectedDay = strip.find((d) => d.key === selectedKey);
  const dueHabits = useMemo(() => {
    const ids = new Set(selectedDay?.listed);
    return habits?.filter((h) => ids.has(h.id));
  }, [habits, selectedDay]);

  // Liste affichée : filtrée par catégorie. Le décompte de l'en-tête, lui, reste
  // global — le score du jour ne change pas selon le filtre actif.
  const visibleHabits = useMemo(
    () => dueHabits?.filter((h) => categoryFilter === null || h.category === categoryFilter),
    [dueHabits, categoryFilter],
  );

  /* ── Réorganisation par glisser-déposer, directement sur la liste ──
   * Le geste vit dans `useDragReorder` (mesure des emplacements, seuils souris /
   * appui long) ; il ne connaît que l'ordre AFFICHÉ. Celui-ci étant un
   * sous-ensemble (habitudes du jour + filtre de catégorie), `applySubsetOrder`
   * reporte le nouvel ordre sur la liste complète — les habitudes non affichées
   * gardent leur place. */
  const habitsRef = useRef(habits);
  habitsRef.current = habits;

  const visibleIds = useMemo(() => (visibleHabits ?? []).map((h) => h.id), [visibleHabits]);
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
    if (!visibleHabits || !dragOrder) return visibleHabits;
    const byId = new Map(visibleHabits.map((h) => [h.id, h]));
    return dragOrder.flatMap((id) => byId.get(id) ?? []);
  }, [visibleHabits, dragOrder]);

  // L'ordre local du glissé ne survit pas aux changements de liste — y compris
  // celui provoqué par sa propre persistance (aucun flicker : même ordre).
  // `resetDragOrder` est stable : l'effet ne se rejoue que sur la liste.
  useEffect(() => {
    resetDragOrder();
  }, [habits, categoryFilter, resetDragOrder]);

  const doneCount = selectedDay?.cells.filter((c) => c.done).length ?? 0;
  const total = selectedDay?.cells.length ?? 0;
  const isToday = daysAgo === 0;
  /** Il reste de quoi avancer, mais plus rien que la journée exige. */
  const onlyOptional =
    isToday && doneCount === total && (dueHabits?.some((h) => meta.get(h.id)?.optional) ?? false);

  const loading = dueHabits === undefined || logs === undefined;
  const hasHabits = (habits?.length ?? 0) > 0;
  const asTable = wide && hasHabits && variant === 'compact';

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
   *  `date` : le jour affiché par défaut, ou celui tapé dans une carte détaillée. */
  function handlePrimaryAction(habit: Habit, date: Date = selected) {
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
      <PageHeader
        title={
          <>
            {greeting(today)}
            {profile?.firstName && <> {profile.firstName}</>}
          </>
        }
        subtitle={
          // Au téléphone, la phrase passe sous les icônes au lieu de se couper en deux.
          <span className="block max-md:-mr-[90px]">
            <span className="inline-block first-letter:uppercase">
              {format(selected, 'EEEE d MMMM', { locale: fr })}
            </span>
            {!loading && onlyOptional && <>. {total > 0 ? 'Plus rien' : 'Rien'} d’obligatoire.</>}
            {!loading && total > 0 && !onlyOptional && <>. {daySummary(doneCount, total, isToday)}</>}
          </span>
        }
      >
        <div className="-mr-2.5 flex shrink-0 self-start md:mr-0 md:self-center">
          {hasHabits && (
            <IconButton
              icon="grid"
              label="Vue détaillée"
              labelled
              pressed={variant === 'detailed'}
              onClick={() => setVariant(variant === 'detailed' ? 'compact' : 'detailed')}
              className={
                variant === 'detailed'
                  ? 'bg-ink text-frame'
                  : 'text-muted hover:text-ink md:bg-surface-2 md:text-ink'
              }
            />
          )}
          {/* La navigation latérale porte déjà les réglages. */}
          <IconButton
            icon="settings"
            label="Réglages"
            onClick={onOpenSettings}
            className="text-muted hover:text-ink md:hidden"
          />
        </div>
      </PageHeader>

      <div className={`${pageWidth} pb-8 xl:grid xl:items-start xl:gap-x-6 2xl:gap-x-8 ${
        hasHabits ? 'xl:grid-cols-[minmax(0,1fr)_280px] 2xl:grid-cols-[minmax(0,1fr)_320px]' : ''
      }`}>
        <div className="@container min-w-0">
        {hasHabits && !asTable && (
          <WeekStrip
            days={strip.slice(-7)}
            selectedKey={selectedKey}
            onSelect={(index) => setDaysAgo(6 - index)}
          />
        )}

        {categories.length >= 2 && (
          <div className="scrollarea -mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:px-0">
            <Chip label="Toutes" active={categoryFilter === null} onClick={() => setCategoryFilter(null)} />
            {categories.map((c) => (
              <Chip
                key={c}
                label={c}
                active={categoryFilter === c}
                onClick={() => setCategoryFilter(categoryFilter === c ? null : c)}
              />
            ))}
          </div>
        )}

        {asTable && (
          <HabitTableHead
            days={strip}
            selectedKey={selectedKey}
            onSelect={(index) => setDaysAgo(strip.length - 1 - index)}
          />
        )}

      <div className={`flex flex-col gap-3 ${asTable ? '' : 'mt-4'}`}>
        {checkins.error && (
          <Notice icon="x" danger onDismiss={checkins.dismissError} dismissLabel="Masquer l’erreur">
            {checkins.error}
          </Notice>
        )}

        {!isToday && (
          <button
            onClick={() => setDaysAgo(0)}
            className="flex min-h-11 items-center gap-2 self-start rounded-chip bg-ink px-4 text-sm font-semibold text-frame"
          >
            Revenir à aujourd’hui
            <Icon name="chevronRight" size={16} stroke={2.2} />
          </button>
        )}

        {loading ? (
          <HabitListSkeleton />
        ) : (habits?.length ?? 0) === 0 ? (
          <FirstHabit onCreate={onCreate} />
        ) : dueHabits.length === 0 ? (
          <EmptyState>
            {isToday ? 'Rien de prévu aujourd’hui. Profite.' : 'Rien n’était prévu ce jour-là.'}
          </EmptyState>
        ) : displayed!.length === 0 ? (
          <EmptyState>Rien dans cette catégorie ce jour-là.</EmptyState>
        ) : (
          // `auto-rows-fr` égalise les hauteurs, même quand un nom passe sur deux
          // lignes : le glisser-déposer s'appuie sur des emplacements uniformes.
          <div
            className={`grid auto-rows-fr ${
              variant === 'detailed' ? 'gap-3 @min-[620px]:grid-cols-2 @min-[1080px]:grid-cols-3' : 'gap-2'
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
                  className={`min-w-0 ${
                    isDragged ? 'relative z-10 select-none rounded-card shadow-lift' : ''
                  }`}
                  style={
                    isDragged
                      ? {
                          transform: `translate(${drag!.dx}px, ${drag!.dy}px) scale(1.02)`,
                          touchAction: 'none',
                        }
                      : undefined
                  }
                >
                  {asTable ? (
                    <HabitTableRow
                      habit={habit}
                      meta={m}
                      selectedKey={selectedKey}
                      onToggle={() => handlePrimaryAction(habit)}
                      onToggleDay={(date) => handlePrimaryAction(habit, date)}
                      onOpen={() => onOpenHabit(habit)}
                      onOpenNote={() => setSheet({ habit, date: selected })}
                    />
                  ) : variant === 'compact' ? (
                    <PaintedRow
                      habit={habit}
                      done={m.done}
                      streak={m.streak}
                      weekLabel={m.weekLabel}
                      log={m.dayLog}
                      onToggle={() => handlePrimaryAction(habit)}
                      onOpen={() => onOpenHabit(habit)}
                      onOpenNote={() => setSheet({ habit, date: selected })}
                    />
                  ) : (
                    <DetailedCard
                      habit={habit}
                      meta={m}
                      onToggle={() => handlePrimaryAction(habit)}
                      onToggleDay={(date) => handlePrimaryAction(habit, date)}
                      onOpen={() => onOpenHabit(habit)}
                      onOpenNote={() => setSheet({ habit, date: selected })}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {(displayed?.length ?? 0) >= 2 && (
          <p className="text-center text-sm text-faint md:text-left">
            Pour réorganiser : {wide ? 'fais glisser une ligne' : 'appui long et glisse'}, ou Alt + ↑/↓ au
            clavier.
          </p>
        )}

        <ArchivedSection />
      </div>
        </div>

        {/* Colonne de droite sur grand écran ; dessous, tout simplement, ailleurs. */}
        <aside className="mt-3 flex flex-col gap-3 xl:sticky xl:top-[73px] xl:mt-0 xl:gap-4 xl:pt-4">
          {!loading && selectedDay && total > 0 && (
            <DayCard
              title={isToday ? 'Aujourd’hui' : format(selected, 'EEEE d MMMM', { locale: fr })}
              day={selectedDay}
            />
          )}

          {!loading && isToday && shouldShowWeeklyRecap(recap, dismissedWeek) && (
            <Notice
              icon="barChart"
              dismissLabel="Masquer le récap de la semaine"
              onDismiss={() => {
                dismissRecapForWeek(recap.weekKey);
                setDismissedWeek(recap.weekKey);
              }}
            >
              {recapSentence(recap)}
            </Notice>
          )}

          {!loading && wide && (
            <OngoingChallenges habits={habits ?? []} logsByHabit={logsByHabit} today={today} />
          )}

          {backupReminder && (
            <button
              onClick={onOpenSettings}
              className={`flex items-center gap-3 rounded-card bg-surface px-4 py-3.5 text-left ${clickableCard}`}
            >
              <Icon name="archive" size={18} className="shrink-0 text-ink" />
              <span className="text-sm leading-snug text-muted">
                Tes données ne vivent que sur cet appareil : pense à exporter une sauvegarde.
              </span>
              <Icon name="chevronRight" size={16} stroke={2} className="ml-auto shrink-0 text-faint" />
            </button>
          )}
        </aside>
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
            setQuantityValue: (value, note) =>
              setQuantityValue(sheet.habit.id, sheet.date, value, note),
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

/* ──────────────────────────── phrases ──────────────────────────── */

/** Un jour manqué n'est jamais reproché : on dit ce qui reste, ou ce qui est fait. */
function daySummary(done: number, total: number, isToday: boolean): string {
  if (done === total) return isToday ? 'Tout est fait, bravo !' : 'Tout était fait.';
  if (!isToday) return `${done} sur ${total}.`;
  const left = total - done;
  if (done === 0) return left === 1 ? 'Une habitude t’attend.' : `${left} habitudes t’attendent.`;
  return left === 1 ? 'Plus qu’une habitude.' : `Encore ${left} habitudes.`;
}

function recapSentence({ pct, deltaPct, bestHabit }: WeeklyRecap): string {
  const delta =
    deltaPct === null || deltaPct === 0
      ? ''
      : `, ${Math.abs(deltaPct)} points de ${deltaPct > 0 ? 'plus' : 'moins'} que la précédente`;
  const best = bestHabit ? ` La plus régulière : ${bestHabit.name}.` : '';
  return `Semaine dernière remplie à ${pct}\u00a0%${delta}.${best}`;
}

/* ──────────────────────────── sous-composants ──────────────────────────── */

/** Bandeau d'information ou d'erreur, qu'on peut masquer. */
function Notice({
  icon,
  danger,
  children,
  onDismiss,
  dismissLabel,
}: {
  icon: IconName;
  danger?: boolean;
  children: React.ReactNode;
  onDismiss: () => void;
  dismissLabel: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-card bg-surface py-2 pl-4 pr-1.5">
      <Icon
        name={icon}
        size={18}
        stroke={1.9}
        className={`shrink-0 ${danger ? 'text-danger' : 'text-ink'}`}
      />
      <p className="min-w-0 flex-1 text-sm leading-snug text-ink">{children}</p>
      <IconButton icon="x" label={dismissLabel} onClick={onDismiss} />
    </div>
  );
}

/**
 * La semaine en cases : une colonne par jour, une case par habitude prévue (dans
 * l'ordre de la liste), peinte quand elle est faite. Une case vide reste vide — ni croix, ni rouge.
 */
function WeekStrip({
  days,
  selectedKey,
  onSelect,
}: {
  days: WeekStripDay[];
  selectedKey: string;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="mt-4 grid grid-cols-7 gap-1 sm:gap-2">
      {days.map((day, index) => {
        const isSelected = day.key === selectedKey;
        const done = day.cells.filter((c) => c.done).length;
        return (
          <button
            key={day.key}
            onClick={() => onSelect(index)}
            aria-pressed={isSelected}
            aria-label={`Voir le ${format(day.date, 'EEEE d MMMM', { locale: fr })}, ${done} sur ${day.cells.length}`}
            className={`flex flex-col items-center gap-1.5 rounded-chip px-1 pb-1.5 pt-1.5 transition-colors sm:px-1.5 ${
              isSelected ? 'bg-surface ring-2 ring-ink' : 'hover:bg-surface'
            }`}
          >
            <span
              className={`flex h-12 w-full flex-col overflow-hidden rounded-cell ${
                // Au-delà d'une dizaine d'habitudes, les interstices mangeraient les cases.
                day.cells.length <= 10 ? 'gap-0.5' : ''
              }`}
            >
              {day.cells.length === 0 ? (
                <span className="flex-1 bg-surface-2" />
              ) : (
                day.cells.map((c) => (
                  <span
                    key={c.id}
                    className="min-h-0 flex-1 transition-colors duration-300"
                    style={{ background: c.done ? c.color : 'var(--color-surface-2)' }}
                  />
                ))
              )}
            </span>
            <span
              className={`text-xs ${isSelected ? 'font-extrabold text-ink' : 'font-medium text-muted'}`}
            >
              {WEEKDAY_INITIALS[day.date.getDay() as Weekday]} {day.date.getDate()}
            </span>
          </button>
        );
      })}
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
  const isBoolean = trackingOf(habit).type === 'BOOLEAN';
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={onActivateKey(onOpen)}
      className={`flex h-full flex-col gap-4 rounded-card bg-surface p-4 ${clickableCard}`}
    >
      <div className="flex items-center gap-3">
        <HabitTile habit={habit} />
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-base font-bold leading-snug text-ink">{habit.name}</div>
          <div className="text-sm text-muted">
            {isBoolean
              ? (meta.weekLabel ?? describeFrequency(habit.frequency))
              : [formatProgress(habit, meta.dayLog?.value ?? 0), meta.weekLabel].filter(Boolean).join(', ')}
          </div>
        </div>
        {isBoolean && meta.done && (
          <span onClick={(e) => e.stopPropagation()}>
            <IconButton icon="pen" label={`Ajouter une note : ${habit.name}`} onClick={onOpenNote} />
          </span>
        )}
        <ActionButton habit={habit} done={meta.done} onClick={onToggle} />
      </div>

      <div className="mt-auto flex items-baseline gap-2 text-sm text-muted">
        {meta.streak > 0 ? (
          <>
            <span className="text-4xl font-extrabold leading-none tracking-tighter text-ink">
              {meta.streak}
            </span>
            <span>{streakUnit(habit, meta.streak)} d’affilée</span>
          </>
        ) : (
          'La série commence quand tu veux.'
        )}
      </div>

      <WeekRow habit={habit} week={meta.week.slice(-7)} onToggleDay={onToggleDay} />
      <MiniHeatGrid habit={habit} heatmap={meta.miniHeatmap} />
    </div>
  );
}

/** Les 7 derniers jours, un tap pour corriger : case pleine = fait, contour =
 *  prévu, atténuée = non prévu (reste tappable, un extra compte au total). */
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
          <span className={`text-xs ${day.isToday ? 'font-extrabold text-ink' : 'text-muted'}`}>
            {day.label}
          </span>
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-[9px] border-2 text-on-color transition-colors ${
              day.complete ? 'border-transparent' : day.due ? 'border-control' : 'border-line'
            }`}
            style={day.complete ? { background: habit.color } : undefined}
          >
            {day.complete && <Icon name="check" size={16} stroke={3} />}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Six mois d'un coup d'œil : chaque semaine occupe une part égale de la largeur. */
function MiniHeatGrid({ habit, heatmap }: { habit: Habit; heatmap: Heatmap }) {
  return (
    <div className="flex gap-0.5">
      {heatmap.weeks.map((week) => (
        <div key={week.key} className="flex flex-1 flex-col gap-0.5">
          {week.days.map((cell) => (
            <span
              key={cell.key}
              className="aspect-square w-full rounded-[2px]"
              style={{ background: cellColor(habit, cell) }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Même gabarit que `PaintedRow` (72 px) : l'arrivée des données ne déplace rien. */
function HabitListSkeleton() {
  return (
    <div role="status" aria-label="Chargement des habitudes" className="grid gap-2">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex h-[72px] items-center gap-3 rounded-card bg-surface px-3.5">
          <Skeleton className="h-11 w-11 rounded-chip" />
          <div className="min-w-0 flex-1">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="mt-2 h-3.5 w-1/3" />
          </div>
          <Skeleton className="h-10 w-10 rounded-chip" />
        </div>
      ))}
    </div>
  );
}

/** Quatre points de départ de nature différente : à cocher, chiffré, chrono, étapes. */
const SUGGESTIONS = ['eau', 'meditation', 'routine-matin', 'coucher-tot'].flatMap(
  (id) => HABIT_TEMPLATES.find((t) => t.id === id) ?? [],
);

/** Tout premier écran : une action évidente, et de quoi commencer sans réfléchir. */
function FirstHabit({ onCreate }: { onCreate: (template?: HabitTemplate) => void }) {
  return (
    <section className="max-w-[1080px] md:pt-4">
      <h2 className="text-xl font-extrabold tracking-tight text-ink">Choisis ta première habitude</h2>
      <p className="mt-1 text-base text-muted">
        Une seule suffit pour commencer. Tu pourras tout ajuster ensuite.
      </p>
      <div className="mt-4 grid gap-2 md:grid-cols-2">
        {SUGGESTIONS.map((t) => (
          <button
            key={t.id}
            onClick={() => onCreate(t)}
            className={`flex min-h-[72px] items-center gap-3 rounded-card bg-surface px-3.5 py-2.5 text-left ${clickableCard}`}
          >
            <HabitTile habit={t} />
            <span className="min-w-0 flex-1 text-base font-bold text-ink">{t.name}</span>
            <Icon name="chevronRight" size={20} stroke={2} className="shrink-0 text-faint" />
          </button>
        ))}
      </div>
      <button onClick={() => onCreate()} className={`${primaryButton} mt-4 w-full sm:w-auto`}>
        <Icon name="plus" size={20} stroke={2.4} />
        Créer une autre habitude
      </button>
    </section>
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
        aria-expanded={open}
        className="flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-muted hover:text-ink"
      >
        <Icon name="archive" size={16} />
        Archivées ({archived.length})
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} stroke={2} />
      </button>
      {open &&
        archived.map((habit) => (
          <div key={habit.id} className="flex items-center gap-3 rounded-card bg-surface px-3.5 py-2.5">
            <HabitTile habit={habit} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-base font-semibold text-ink">{habit.name}</div>
              <div className="text-sm text-muted">{describeFrequency(habit.frequency)}</div>
            </div>
            <button
              onClick={() => void unarchiveHabit(habit.id)}
              className="min-h-10 rounded-chip bg-surface-2 px-3.5 text-sm font-semibold text-ink"
            >
              Restaurer
            </button>
            <IconButton
              icon="trash"
              label={`Supprimer définitivement ${habit.name}`}
              onClick={() => setToDelete(habit)}
              className="text-muted hover:text-danger"
            />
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
