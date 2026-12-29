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
  resumeHabit,
  setDay,
  type DayChoice,
} from '../../hooks/useHabits.ts';
import { format, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  useAllLogs,
  groupLogsByHabit,
  setQuantityValue,
  setNote,
  toggleChecklistItem,
} from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { getLastBackupAt, getFirstSeenAt } from '../../hooks/useBackup.ts';
import { needsBackupReminder } from '../../lib/backupReminder.ts';
import {
  describeEnd,
  describeFrequency,
  dayKey,
  WEEKDAY_INITIALS,
} from '../../lib/frequency.ts';
import type { Weekday } from '../../db/types.ts';
import { trackingOn } from '../../lib/versions.ts';
import {
  describePeriod,
  expectedDays,
  historicalResult,
  firstCountedDay,
  isScheduledDay,
  nextTime,
  describeRecord,
  recentRecord,
  scanStreaks,
  periodCount,
  streakUnit,
  type RecentRecord,
  type StreakScan,
} from '../../lib/streaks.ts';
import { describeForgotten, forgotYesterday } from '../../lib/yesterday.ts';
import { habitSignature } from '../../lib/habitMemo.ts';
import { applySubsetOrder } from '../../lib/habitOrder.ts';
import { capitalize } from '../../lib/habitPhrase.ts';
import { MOMENT_LABELS, byMoment } from '../../lib/moments.ts';
import { useMoments } from '../../hooks/useStoredFlag.ts';
import { rememberUndo } from '../../hooks/useUndo.ts';
import { showNotice } from '../../hooks/useNotice.ts';
import { useYearOffer } from '../../hooks/useYearOffer.ts';
import { YEAR_OFFER_MIN_DAYS, yearToOffer } from '../../lib/yearRecap.ts';
import { moveItem } from '../../lib/dragReorder.ts';
import { useDragReorder } from '../../hooks/useDragReorder.ts';
import { buildWeeklyRecap, shouldShowWeeklyRecap, type WeeklyRecap } from '../../lib/weeklyRecap.ts';
import { getDismissedRecapWeek, dismissRecapForWeek } from '../../hooks/useWeeklyRecap.ts';
import { useDonePlace } from '../../hooks/useDonePlace.ts';
import { useSettled } from '../../hooks/useSettled.ts';
import { useYesterdayNudge } from '../../hooks/useYesterdayNudge.ts';
import { useEarnedBadges } from '../../hooks/useBadges.ts';
import {
  hasProgress,
  isDayComplete,
  formatProgress,
  trackingOf,
  logsByDate,
  targetOf,
  plural,
  formatPct,
} from '../../lib/tracking.ts';
import { buildYearHeatmap, type Heatmap } from '../../lib/heatmap.ts';
import { cellStyle } from '../../lib/color.ts';
import { DAY_STATE_LABELS, dayStates } from '../../lib/dayState.ts';
import { describePause, pauseOn } from '../../lib/pauses.ts';
import { categoryColor } from '../../constants/categoryColors.ts';
import { HABIT_TEMPLATES, type HabitTemplate } from '../../constants/habitTemplates.ts';
import { applyPendingCheckins } from '../../lib/optimisticCheckins.ts';
import { useOptimisticCheckins } from '../../hooks/useOptimisticCheckins.ts';
import { ActionButton, PaintedRow, ResumeButton } from '../habits/HabitRow.tsx';
import { DayLegend } from '../habits/DayLegend.tsx';
import { Icon, type IconName } from '../ui/Icon.tsx';
import {
  Chip,
  EmptyState,
  HabitTile,
  IconButton,
  BackHeader,
  PageHeader,
  clickableCard,
  pageWidth,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';
import { WIDE, useMediaQuery } from '../../hooks/useMediaQuery.ts';
import { HabitTableHead, HabitTableRow, TABLE_DAYS } from './HabitTable.tsx';
import { DayCard, OngoingChallenges } from './HomeAside.tsx';
import type { HabitMeta, WeekDayCell, WeekStripDay } from './homeTypes.ts';
import { Skeleton } from '../ui/Skeleton.tsx';
import { DeleteHabitDialog } from '../habits/DeleteHabitDialog.tsx';
import { onActivateKey } from '../ui/a11y.ts';
import { QuickEntrySheet } from '../habits/QuickEntrySheet.tsx';

type Variant = 'compact' | 'detailed';

/** Semaines visibles dans la mini-grille de `DetailedCard` (largeur auto via
 *  flex — cette constante ne fixe que la densité/l'historique affiché). */
const MINI_WEEKS = 26;

interface HomeScreenProps {
  onBack?: () => void;
  /** `logs` : son historique, déjà lu ici. */
  onOpenHabit: (habit: Habit, logs: HabitLog[]) => void;
  onOpenSettings: () => void;
  /** Création, éventuellement à partir d'un modèle suggéré. */
  onCreate: (template?: HabitTemplate) => void;
  /** Change quand il faut repartir d'aujourd'hui et de toutes les catégories : une
   *  habitude qu'on vient de créer resterait sinon cachée par le jour ou le filtre
   *  gardés d'avant. */
  freshStart?: number;
  /** Bilan de cette année-là. */
  onOpenYear?: (year: number) => void;
}

/**
 * Écran « Aujourd'hui » : check-in en un tap. La semaine en haut est aussi une
 * navigation — toucher un jour l'affiche, pour le consulter ou corriger un oubli.
 */
export function HomeScreen({ onBack, onOpenHabit, onOpenSettings, onCreate, freshStart = 0, onOpenYear }: HomeScreenProps) {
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
  const [chosenCategory, setCategoryFilter] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(freshStart);
  if (startedAt !== freshStart) {
    setStartedAt(freshStart);
    setDaysAgo(0);
    setCategoryFilter(null);
  }
  /** Saisie rapide ouverte : habitude + jour visé (aujourd'hui ou rétroactif). */
  const [sheet, setSheet] = useState<{ habit: Habit; date: Date } | null>(null);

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
    new Map<
      string,
      { signature: string; scan: StreakScan; record: RecentRecord | null; miniHeatmap: Heatmap }
    >(),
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
        const scan = scanStreaks(habit, hl, today);
        cache = {
          signature,
          scan,
          record: scan.current === 0 ? recentRecord(habit, hl, today) : null,
          miniHeatmap: buildYearHeatmap(habit, hl, today, MINI_WEEKS, scan.frozenDays),
        };
        lourds.current.set(habit.id, cache);
      }
      const scan = cache.scan;

      const stateOf = dayStates(habit, byDate, today, scan.frozenDays);
      const week: WeekDayCell[] = [];
      for (let i = shownDays - 1; i >= 0; i--) {
        const d = subDays(today, i);
        const key = dayKey(d);
        const entry = byDate.get(key);
        const target = targetOf(trackingOn(habit, key), entry);
        week.push({
          date: d,
          key,
          label: WEEKDAY_INITIALS[d.getDay() as Weekday],
          state: stateOf(d),
          pct: stateOf(d) === 'partial' && target > 0 ? Math.min(100, Math.round(100 * (entry?.value ?? 0) / target)) : 0,
          isToday: i === 0,
        });
      }
      const done = historicalResult(habit, byDate.get(selectedKey)) === true;
      const count = periodCount(habit, byDate, selected, selected);
      const pause = done ? undefined : pauseOn(habit, selectedKey);
      m.set(habit.id, {
        done,
        pause: pause && {
          label: describePause(pause, selectedKey, todayKey),
          ...(selectedKey === todayKey ? { onResume: () => void resumeHabit(habit.id) } : {}),
        },
        optional: !done && !pause && count !== null && count.times !== null && count.done < count.times,
        streak: scan.current,
        record: cache.record,
        weekLabel: describePeriod(habit, byDate, selected, today),
        miniHeatmap: cache.miniHeatmap,
        week,
        forgotten: forgotYesterday(stateOf, byDate, today),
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
      const first = firstCountedDay(habit, byDate.values());
      const isExpected = expectedDays(habit, byDate);
      for (const day of days) {
        // Une simple note ne rend pas une journée plus longue.
        const entry = byDate.get(day.key);
        const log = entry && hasProgress(entry) ? entry : undefined;
        // En pause, l'habitude reste affichée — on doit pouvoir la reprendre.
        if (!log && (day.key < first || !isScheduledDay(day.date, habit))) continue;
        day.listed.push(habit.id);
        // Attendue ce jour-là, ou saisie en plus : les deux comptent dans la journée.
        if (!isExpected(day.date) || historicalResult(habit, log) === null) continue;
        day.cells.push({ id: habit.id, color: habit.color, done: historicalResult(habit, log) === true });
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
  // Une catégorie dont la dernière habitude est partie n'a plus de pastille à toucher
  // pour en sortir : elle ne filtre plus.
  const categoryFilter =
    chosenCategory !== null && categories.length >= 2 && categories.includes(chosenCategory)
      ? chosenCategory
      : null;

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

  /* Les habitudes faites restent en place, descendent ou s'effacent, au choix. */
  const [donePlace] = useDonePlace();
  const settledDone = useSettled(
    donePlace === 'inPlace'
      ? ''
      : (visibleHabits ?? []).filter((h) => meta.get(h.id)?.done).map((h) => h.id).join(' '),
    `${selectedKey} ${donePlace} ${categoryFilter} ${visibleHabits !== undefined && logs !== undefined}`,
  );
  const settledIds = useMemo(() => new Set(settledDone.split(' ')), [settledDone]);
  /** Jour pour lequel on a demandé à revoir les habitudes masquées. */
  const [revealedDay, setRevealedDay] = useState<string | null>(null);
  const revealed = revealedDay === selectedKey;
  const arranged = useMemo(() => {
    if (!visibleHabits || donePlace === 'inPlace') return visibleHabits;
    const left = visibleHabits.filter((h) => !settledIds.has(h.id));
    if (donePlace === 'hidden' && !revealed) return left;
    return [...left, ...visibleHabits.filter((h) => settledIds.has(h.id))];
  }, [visibleHabits, donePlace, settledIds, revealed]);
  const putAway =
    donePlace === 'hidden' ? (visibleHabits?.filter((h) => settledIds.has(h.id)).length ?? 0) : 0;

  /* ── Réorganisation par glisser-déposer, directement sur la liste ──
   * Le geste vit dans `useDragReorder` (mesure des emplacements, seuils souris /
   * appui long) ; il ne connaît que l'ordre AFFICHÉ. Celui-ci étant un
   * sous-ensemble (habitudes du jour + filtre de catégorie), `applySubsetOrder`
   * reporte le nouvel ordre sur la liste complète — les habitudes non affichées
   * gardent leur place. */
  const habitsRef = useRef(habits);
  habitsRef.current = habits;

  /** Les faites sont affichées à part, pas rangées ailleurs : chaque groupe se réordonne
   *  entre soi, sinon un glissé enregistrerait leur place du moment. */
  function saveOrder(nextIds: string[]) {
    const fullIds = (habitsRef.current ?? []).map((h) => h.id);
    const left = nextIds.filter((id) => !settledIds.has(id));
    const done = nextIds.filter((id) => settledIds.has(id));
    void reorderHabits(applySubsetOrder(applySubsetOrder(fullIds, left), done));
  }

  const {
    onPointerDown: onCardPointerDown,
    drag,
    order: dragOrder,
    isAfterDrag,
    reset: resetDragOrder,
  } = useDragReorder(saveOrder);

  /** Réorganisation au clavier : le glisser-déposer est inaccessible sans
   *  pointeur, Alt+↑/↓ sur une carte focalisée offre le même résultat. */
  function moveByKeyboard(e: React.KeyboardEvent, habitId: string, ids: string[]) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const from = ids.indexOf(habitId);
    const to = from + (e.key === 'ArrowUp' ? -1 : 1);
    if (from === -1 || to < 0 || to >= ids.length) return;
    e.preventDefault();
    saveOrder(moveItem(ids, from, to));
  }

  const displayed = useMemo(() => {
    if (!arranged || !dragOrder) return arranged;
    const byId = new Map(arranged.map((h) => [h.id, h]));
    const ids = applySubsetOrder(arranged.map((h) => h.id), dragOrder);
    return ids.flatMap((id) => byId.get(id) ?? []);
  }, [arranged, dragOrder]);

  /* Une liste par moment de la journée si on l'a demandé, sinon une seule. */
  const [withMoments] = useMoments();
  const groups = useMemo(() => {
    const all = displayed ?? [];
    const moments = withMoments ? byMoment(all) : [];
    // Un seul moment : son titre n'apprendrait rien.
    if (moments.length < 2) return [{ moment: null, habits: all }];
    return moments;
  }, [displayed, withMoments]);

  // L'ordre local du glissé ne survit pas aux changements de liste — y compris
  // celui provoqué par sa propre persistance (aucun flicker : même ordre).
  // `resetDragOrder` est stable : l'effet ne se rejoue que sur la liste.
  useEffect(() => {
    resetDragOrder();
  }, [habits, categoryFilter, settledDone, resetDragOrder]);

  const doneCount = selectedDay?.cells.filter((c) => c.done).length ?? 0;
  const total = selectedDay?.cells.length ?? 0;
  const isToday = daysAgo === 0;
  /** Il reste de quoi avancer, mais plus rien que la journée exige. */
  const onlyOptional =
    isToday && doneCount === total && (dueHabits?.some((h) => meta.get(h.id)?.optional) ?? false);

  const loading = dueHabits === undefined || logs === undefined;
  const noFixedExpectations = total === 0 && !onlyOptional;
  const hasHabits = (habits?.length ?? 0) > 0;
  const asTable = wide && hasHabits && variant === 'compact';

  // Rappel seulement s'il y a des données à perdre (au moins une habitude).
  const backupReminder = useMemo(
    () => (habits?.length ?? 0) > 0 && needsBackupReminder(getLastBackupAt(), getFirstSeenAt(), today),
    [habits, today],
  );

  const nudge = useYesterdayNudge(todayKey);
  const forgotten = isToday && !nudge.dismissed ? (habits ?? []).filter((h) => meta.get(h.id)?.forgotten) : [];

  /* Le bilan se propose autour du nouvel an, à qui a une année à raconter. */
  const offerYear = yearToOffer(today);
  const yearOffer = useYearOffer(offerYear);
  const daysInYear = useMemo(() => {
    if (offerYear === null) return 0;
    return new Set(logs?.filter((l) => l.date.startsWith(`${offerYear}-`)).map((l) => l.date)).size;
  }, [logs, offerYear]);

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
      rememberUndo(() => {
        checkins.toggle(habit.id, date, done);
        showNotice({ message: `« ${habit.name} » : c’est annulé.`, seconds: 4 });
      });
    } else {
      setSheet({ habit, date });
    }
  }

  /** Case d'un jour : aujourd'hui se coche d'un geste ; un jour d'avant demande lequel
   *  des trois il était — fait, passé ou manqué. */
  function handleDayCell(habit: Habit, date: Date) {
    if (dayKey(date) === todayKey) handlePrimaryAction(habit, date);
    else setSheet({ habit, date });
  }

  /** Jour visé par la feuille, relu à chaque rendu : un choix s'y voit aussitôt.
   *  Muet pour « fait / pas fait » aujourd'hui, où la feuille ne sert qu'à la note. */
  function sheetDay(habit: Habit, date: Date) {
    if (trackingOf(habit).type === 'BOOLEAN' && dayKey(date) === todayKey) return undefined;
    const live = habits?.find((h) => h.id === habit.id) ?? habit;
    const hl = logsByHabit.get(habit.id) ?? [];
    const scan = scanStreaks(live, hl, today);
    return {
      state: dayStates(live, logsByDate(hl), today, scan.frozenDays)(date),
      streak: scan.current,
      onChoose: (choice: DayChoice) => setDay(habit.id, date, choice),
    };
  }

  /** États visibles dans le tableau, à expliquer dessous. */
  const tableStates = new Set(
    asTable ? displayed?.flatMap((h) => meta.get(h.id)?.week.map((d) => d.state) ?? []) : [],
  );

  const summary = (
          <span className="block">
            <span className="inline-block first-letter:uppercase">
              {format(selected, 'EEEE d MMMM', { locale: fr })}
            </span>
            {!loading && onlyOptional && <>. {total > 0 ? 'Plus rien' : 'Rien'} d’obligatoire.</>}
            {!loading && total > 0 && !onlyOptional && <>. {daySummary(doneCount, total, isToday)}</>}
            {!loading && noFixedExpectations && <>. Aucune habitude obligatoire ce jour.</>}
          </span>
  );
  const actions = (
        <div className="flex shrink-0 self-start md:self-center">
          {hasHabits && (
            <IconButton
              icon="grid"
              label="Vue détaillée"
              labelled
              pressed={variant === 'detailed'}
              onClick={() => setVariant(variant === 'detailed' ? 'compact' : 'detailed')}
              className={
                variant === 'detailed'
                  ? 'bg-action-primary text-on-action-primary'
                  : 'max-md:text-inherit md:bg-surface-2 md:text-ink'
              }
            />
          )}
          {/* La navigation latérale porte déjà les réglages. */}
          <IconButton
            icon="settings"
            label="Réglages"
            onClick={onOpenSettings}
            className="md:hidden"
          />
        </div>
  );

  return (
    <div>
      {wide ? (
        <PageHeader {...(onBack ? { onBack } : {})} title="Mes habitudes" subtitle={summary}>
          {actions}
        </PageHeader>
      ) : (
        <BackHeader title="Derniers jours" parent="Mes habitudes" onBack={() => onBack?.()} subtitle={summary}>
          {actions}
        </BackHeader>
      )}

      <div className={`${pageWidth} pb-8 xl:grid xl:items-start xl:gap-x-6 2xl:gap-x-8 ${
        hasHabits ? 'xl:grid-cols-[minmax(0,1fr)_280px] 2xl:grid-cols-[minmax(0,1fr)_320px]' : ''
      }`}>
        <div className="@container min-w-0">
        {/* En tête, et non sous la liste : c'est la seule protection contre une perte
            de données, il faut le voir sans défiler. Il s'en va après un export. */}
        {backupReminder && <BackupReminder onOpen={onOpenSettings} className="mt-4" />}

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
                dot={categoryColor(c)}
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
            className="flex min-h-11 items-center gap-2 self-start rounded-chip bg-action-primary px-4 text-sm font-semibold text-on-action-primary transition duration-150 active:scale-[0.97]"
          >
            Revenir à aujourd’hui
            <Icon name="chevronRight" size={16} stroke={2.2} />
          </button>
        )}

        {!loading && forgotten.length > 0 && (
          <Notice icon="calendar" onDismiss={nudge.dismiss} dismissLabel="Ne pas remplir hier">
            {describeForgotten(forgotten.map((h) => h.name))}
            <button
              onClick={() => {
                setCategoryFilter(null);
                setDaysAgo(1);
              }}
              className="block min-h-11 font-semibold underline underline-offset-4"
            >
              Remplir hier
            </button>
          </Notice>
        )}

        {loading ? (
          <HabitListSkeleton />
        ) : (habits?.length ?? 0) === 0 ? (
          <FirstHabit onCreate={onCreate} />
        ) : dueHabits.length === 0 ? (
          <EmptyState>
            {isToday ? 'Rien de prévu aujourd’hui. Profite.' : 'Rien n’était prévu ce jour-là.'}
          </EmptyState>
        ) : visibleHabits!.length === 0 ? (
          <EmptyState>Rien dans cette catégorie ce jour-là.</EmptyState>
        ) : displayed!.length === 0 ? (
          <EmptyState>{isToday ? 'Tout est fait, bravo !' : 'Tout était fait.'}</EmptyState>
        ) : (
          groups.map((group) => {
          const ids = group.habits.map((h) => h.id);
          return (
          <section key={group.moment ?? 'all'} aria-labelledby={group.moment ? `moment-${group.moment}` : undefined}>
          {group.moment && (
            <h2 id={`moment-${group.moment}`} className="mb-2 mt-1 text-base titre text-ink">
              {MOMENT_LABELS[group.moment]}
            </h2>
          )}
          {/* `auto-rows-fr` égalise les hauteurs, même quand un nom passe sur deux
              lignes : le glisser-déposer s'appuie sur des emplacements uniformes. */}
          <div
            className={`grid auto-rows-fr ${
              variant === 'detailed' ? 'gap-3 @min-[620px]:grid-cols-2 @min-[1080px]:grid-cols-3' : 'gap-2'
            }${drag ? ' select-none' : ''}`}
          >
            {group.habits.map((habit) => {
              const m = meta.get(habit.id)!;
              const isDragged = drag?.id === habit.id;
              return (
                <div
                  key={habit.id}
                  onPointerDown={(e) => onCardPointerDown(e, habit.id, ids)}
                  onClickCapture={(e) => {
                    if (isAfterDrag()) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  onKeyDown={(e) => moveByKeyboard(e, habit.id, ids)}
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
                      onToggleDay={(date) => handleDayCell(habit, date)}
                      onOpen={() => onOpenHabit(habit, logsByHabit.get(habit.id) ?? [])}
                      onOpenNote={() => setSheet({ habit, date: selected })}
                    />
                  ) : variant === 'compact' ? (
                    <PaintedRow
                      // Changer de jour montre un autre jour : rien ne s'y peint ni ne s'y coche.
                      key={selectedKey}
                      habit={habit}
                      done={m.done}
                      streak={m.streak}
                      weekLabel={m.weekLabel}
                      log={m.dayLog}
                      pause={m.pause}
                      onToggle={() => handlePrimaryAction(habit)}
                      onOpen={() => onOpenHabit(habit, logsByHabit.get(habit.id) ?? [])}
                      onOpenNote={() => setSheet({ habit, date: selected })}
                    />
                  ) : (
                    <DetailedCard
                      key={selectedKey}
                      habit={habit}
                      meta={m}
                      onToggle={() => handlePrimaryAction(habit)}
                      onToggleDay={(date) => handleDayCell(habit, date)}
                      onOpen={() => onOpenHabit(habit, logsByHabit.get(habit.id) ?? [])}
                      onOpenNote={() => setSheet({ habit, date: selected })}
                    />
                  )}
                </div>
              );
            })}
          </div>
          </section>
          );
          })
        )}

        {!loading && putAway > 0 && (
          <button
            onClick={() => setRevealedDay(revealed ? null : selectedKey)}
            aria-expanded={revealed}
            className={`${secondaryButton} md:self-start`}
          >
            {revealed ? 'Masquer' : 'Afficher'} {putAway === 1 ? 'l’habitude faite' : `les ${putAway} habitudes faites`}
          </button>
        )}

        {asTable && displayed?.[0] && <DayLegend habit={displayed[0]} states={tableStates} />}

        {(displayed?.length ?? 0) >= 2 && (
          <p className="text-center text-sm text-faint md:text-left">
            Pour réorganiser :{' '}
            {wide ? 'fais glisser une ligne, ou Alt + ↑/↓ au clavier.' : 'appui long et glisse.'}
          </p>
        )}

        {!loading && isToday && (
          <NotTodaySection
            habits={(habits ?? []).filter((h) => !selectedDay?.listed.includes(h.id))}
            today={today}
            onOpen={(habit) => onOpenHabit(habit, logsByHabit.get(habit.id) ?? [])}
          />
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

          {!loading && isToday && onOpenYear && offerYear !== null && yearOffer.offered && daysInYear >= YEAR_OFFER_MIN_DAYS && (
            <YearNotice year={offerYear} onDismiss={yearOffer.dismiss} onOpen={onOpenYear} />
          )}

          {!loading && wide && (
            <OngoingChallenges habits={habits ?? []} logsByHabit={logsByHabit} today={today} />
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
          day={sheetDay(sheet.habit, sheet.date)}
          actions={{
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

function recapSentence({ pct, done, expected, deltaPct, bestHabit }: WeeklyRecap): string {
  const delta =
    deltaPct === null || deltaPct === 0
      ? ''
      : `, ${plural(Math.abs(deltaPct), 'point')} de ${deltaPct > 0 ? 'plus' : 'moins'} que la précédente`;
  const best = bestHabit && bestHabit.pct > 0 ? ` La plus régulière : ${bestHabit.name}.` : '';
  return `Semaine dernière remplie à ${formatPct(pct)} (${done} sur ${expected})${delta}.${best}`;
}

/* ──────────────────────────── sous-composants ──────────────────────────── */

/** Autour du nouvel an, l'année écoulée. */
export function YearNotice({ year, onDismiss, onOpen }: { year: number; onDismiss: () => void; onOpen: (year: number) => void }) {
  return (
    <Notice icon="calendar" dismissLabel="Masquer le bilan de l’année" onDismiss={onDismiss}>
      Ton année {year} tient sur un écran.
      <button
        onClick={() => {
          onDismiss();
          onOpen(year);
        }}
        className="block min-h-11 font-semibold text-action-link underline underline-offset-4"
      >
        Voir mon année
      </button>
    </Notice>
  );
}

/** En tête d'écran : la seule protection contre une perte de données. */
export function BackupReminder({ onOpen, className = '' }: { onOpen: () => void; className?: string }) {
  return (
    <button
      onClick={onOpen}
      className={`flex w-full items-center gap-3 rounded-card bg-surface px-4 py-3 text-left ${clickableCard} ${className}`}
    >
      <Icon name="archive" size={20} className="shrink-0 text-ink" />
      <span className="text-sm leading-snug text-ink">
        Tes données ne vivent que sur cet appareil : pense à exporter une sauvegarde.
      </span>
      <Icon name="chevronRight" size={18} stroke={2} className="ml-auto shrink-0" />
    </button>
  );
}

/** Bandeau d'information ou d'erreur, qu'on peut masquer. */
export function Notice({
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
  const active = days.findIndex((d) => d.key === selectedKey);
  return (
    <div className="relative mt-4 grid grid-cols-7 gap-(--gap) [--gap:4px] sm:[--gap:8px]">
      {/* Un seul repère, qui va d'un jour à l'autre. */}
      {active >= 0 && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[calc((100%-6*var(--gap))/7)] rounded-chip bg-surface ring-2 ring-ink transition-transform duration-200"
          style={{ transform: `translateX(calc(${active} * (100% + var(--gap))))` }}
        />
      )}
      {days.map((day, index) => {
        const isSelected = day.key === selectedKey;
        const done = day.cells.filter((c) => c.done).length;
        return (
          <button
            key={day.key}
            onClick={() => onSelect(index)}
            aria-pressed={isSelected}
            aria-label={`Voir le ${format(day.date, 'EEEE d MMMM', { locale: fr })}, ${done} sur ${day.cells.length}`}
            className={`relative flex flex-col items-center gap-1.5 rounded-chip px-1 pb-1.5 pt-1.5 transition-colors sm:px-1.5 ${
              isSelected ? '' : 'hover:bg-surface'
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
                    style={{ background: c.done ? 'var(--color-progress)' : 'var(--color-surface-2)' }}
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
            {meta.pause
              ? meta.pause.label
              : isBoolean
              ? (meta.weekLabel ?? describeFrequency(habit.frequency))
              : [formatProgress(habit, meta.dayLog?.value ?? 0), meta.weekLabel].filter(Boolean).join(', ')}
          </div>
        </div>
        {isBoolean && (meta.done || meta.dayLog?.note) && (
          <span onClick={(e) => e.stopPropagation()}>
            <IconButton icon="pen" label={`${meta.dayLog?.note ? 'Relire la note' : 'Ajouter une note'} : ${habit.name}`} onClick={onOpenNote} />
          </span>
        )}
        {meta.pause?.onResume ? (
          <ResumeButton habit={habit} onClick={meta.pause.onResume} />
        ) : (
          <ActionButton habit={habit} done={meta.done} onClick={onToggle} />
        )}
      </div>

      <div className="mt-auto flex items-baseline gap-2 text-sm text-muted">
        {meta.streak > 0 ? (
          <>
            <span className="text-4xl titre leading-none text-ink">
              {meta.streak}
            </span>
            <span>{streakUnit(habit, meta.streak)} d’affilée</span>
          </>
        ) : (
          // Un oubli n'efface pas les semaines d'avant.
          (meta.record ? `${describeRecord(habit, meta.record)}.` : 'La série commence quand tu veux.')
        )}
      </div>

      <WeekRow habit={habit} week={meta.week.slice(-7)} onToggleDay={onToggleDay} />
      <div>
        <MiniHeatGrid habit={habit} heatmap={meta.miniHeatmap} />
        <p className="mt-1.5 text-xs text-muted">6 derniers mois</p>
      </div>
    </div>
  );
}

/** Les 7 derniers jours, un tap pour corriger (états : cf. `cellStyle`). Un jour
 *  sans rien de prévu reste tappable, un extra compte au total. */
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
          aria-label={`${day.state === 'done' ? 'Modifier' : 'Compléter'} ${
            day.isToday ? 'aujourd’hui' : `le ${day.key}`
          } : ${DAY_STATE_LABELS[day.state]}`}
          className="flex flex-col items-center gap-1"
        >
          <span className={`text-xs ${day.isToday ? 'font-extrabold text-ink' : 'text-muted'}`}>
            {day.label}
          </span>
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-inner ${
              day.state === 'done' ? 'text-on-color' : 'text-ink'
            }`}
            style={cellStyle(habit, { state: day.state, level: 4 }, true)}
          >
            {day.state === 'done' && <Icon name="check" size={16} stroke={3} />}
            {day.state === 'frozen' && <Icon name="snowflake" size={14} stroke={2} />}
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
              className="aspect-square w-full rounded-mark"
              style={cellStyle(habit, cell)}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Même gabarit que `PaintedRow` (72 px) : l'arrivée des données ne déplace rien. */
export function HabitListSkeleton() {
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
export function FirstHabit({ onCreate }: { onCreate: (template?: HabitTemplate) => void }) {
  return (
    <section className="max-w-[1080px] md:pt-4">
      <h2 className="text-xl titre text-ink">Choisis ta première habitude</h2>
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
        Créer la mienne
      </button>
    </section>
  );
}

/** Les habitudes que ce jour ne demande pas, sinon introuvables : un rythme de deux
 *  semaines ne passe pas toujours dans les jours affichés, une habitude terminée jamais. */
function NotTodaySection({
  habits,
  today,
  onOpen,
}: {
  habits: Habit[];
  today: Date;
  onOpen: (habit: Habit) => void;
}) {
  const [open, setOpen] = useState(false);
  if (habits.length === 0) return null;
  return (
    <div className="mt-2 flex flex-col gap-2">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-muted hover:text-ink"
      >
        <Icon name="calendar" size={16} />
        Pas prévues aujourd’hui ({habits.length})
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} stroke={2} />
      </button>
      {open &&
        habits.map((habit) => {
          const next = nextTime(today, habit);
          return (
            <button
              key={habit.id}
              onClick={() => onOpen(habit)}
              className={`flex items-center gap-3 rounded-card bg-surface px-3.5 py-2.5 text-left ${clickableCard}`}
            >
              <HabitTile habit={habit} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-ink">{habit.name}</span>
                <span className="block text-sm text-muted">
                  {next
                    ? `Prochaine fois ${format(next, 'EEEE d MMMM', { locale: fr })}`
                    : capitalize(habit.endDate ? describeEnd(habit.endDate, dayKey(today)) : 'aucune date prévue')}
                </span>
              </span>
              <Icon name="chevronRight" size={16} stroke={2} className="shrink-0 text-faint" />
            </button>
          );
        })}
    </div>
  );
}


export function ArchivedSection() {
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
              className={`${secondaryButton} !px-3.5`}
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
        <DeleteHabitDialog habit={toDelete}
          onConfirm={async()=>{await deleteHabit(toDelete.id);setToDelete(null);}}
          onCancel={()=>setToDelete(null)}/>
      )}
    </div>
  );
}
