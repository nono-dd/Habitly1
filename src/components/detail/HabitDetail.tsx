import { useMemo, useState } from 'react';
import { parseISO } from 'date-fns';
import type { Goal, Habit, HabitLog } from '../../db/types.ts';
import { useLogsOfHabit, setQuantityValue } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { DESKTOP, useMediaQuery } from '../../hooks/useMediaQuery.ts';
import { useTopOnChange } from '../../hooks/useTopOnChange.ts';
import { useBackLayer } from '../../hooks/useBackButton.ts';
import { leave } from '../../hooks/useUnsavedGuard.ts';
import { pauseHabit, resumeHabit, useHabit } from '../../hooks/useHabits.ts';
import { getHabitStats } from '../../lib/streaks.ts';
import { logsByDate } from '../../lib/tracking.ts';
import { dayKey } from '../../lib/frequency.ts';
import { buildYearHeatmap } from '../../lib/heatmap.ts';
import { dayStates } from '../../lib/dayState.ts';
import { pauseOn } from '../../lib/pauses.ts';
import { Icon } from '../ui/Icon.tsx';
import { MenuItem } from '../ui/MenuItem.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import { Waiting } from '../ui/Waiting.tsx';
import { BackHeader, Facts, linkButton, pageWidth, press, primaryButton, secondaryButton } from '../ui/kit.tsx';
import { HabitCalendar } from '../calendar/HabitCalendar.tsx';
import { PublicDaySheet, chooseDay } from '../calendar/PublicDaySheet.tsx';
import { DayLegend } from '../habits/DayLegend.tsx';
import { DeleteHabitDialog } from '../habits/DeleteHabitDialog.tsx';
import { PauseSheet } from '../habits/PauseSheet.tsx';
import { StreakCard } from './StreakCard.tsx';
import { habitFacts } from './habitFacts.ts';
import { HabitGoals } from './HabitGoals.tsx';
import { HabitNotes } from './HabitNotes.tsx';
import { HeatGrid } from './HeatGrid.tsx';

const YEAR_WEEKS = 53;
/** Six mois, en grandes cases : ce qu'on vient corriger au téléphone est récent. */
const RECENT_WEEKS = 26;

export type View = 'settings' | 'calendar';

interface HabitDetailProps {
  habit: Habit;
  /** Historique déjà lu par l'écran d'où l'on vient : la fiche s'ouvre complète, sans
   *  attendre la base. Celle-ci prend le relais dès qu'elle répond. */
  knownLogs?: HabitLog[] | undefined;
  onBack: () => void;
  onEdit: (habit: Habit) => void;
  onArchive?: ((habit: Habit) => void | Promise<void>) | undefined;
  onDelete?: ((habit: Habit) => void | Promise<void>) | undefined;
  /** Vue ouverte d'abord : ses réglages, ou son calendrier depuis Progression. */
  start?: View;
  /** Ouvre un objectif que cette habitude fait avancer. */
  onOpenGoal?: (goal: Goal) => void;
  /** Écran d'où l'on vient, pour le fil d'Ariane. */
  parent?: string;
}

/** Même historique, relu : inutile de redessiner toute la fiche. */
function sameLogs(a: HabitLog[], b: HabitLog[]): boolean {
  if (a.length !== b.length) return false;
  const known = new Map(b.map((log) => [log.id, JSON.stringify(log)]));
  return a.every((log) => known.get(log.id) === JSON.stringify(log));
}

/** Fiche d'une habitude : ses réglages d'un côté, son calendrier de l'autre ; côte à côte sur ordinateur. */
export function HabitDetail({ habit: opened, knownLogs, onBack, onEdit, onArchive, onDelete, onOpenGoal, parent = 'Aujourd’hui', start = 'settings' }: HabitDetailProps) {
  // `opened` date de l'ouverture : une pause posée ici ne s'y verrait pas.
  const live = useHabit(opened.id);
  // Relue à l'identique, on garde l'objet reçu : un autre ferait tout recalculer pour rien.
  const habit = useMemo(
    () => (live && JSON.stringify(live) !== JSON.stringify(opened) ? live : opened),
    [live, opened],
  );
  /* Une seule habitude est affichée : la lire par l'index `habitId` plutôt que de
     relire toute la table pour en jeter le reste. `useLiveQuery` rejoue sa
     requête à chaque écriture, donc chaque tap sur la grille payait l'historique
     de TOUTES les habitudes (mesuré : 50,9 ms contre 26,5 à 3 600 logs, et
     l'écart grandit avec le nombre d'habitudes). */
  const readLogs = useLogsOfHabit(habit.id);
  const sameAsKnown = useMemo(
    () => readLogs !== undefined && knownLogs !== undefined && sameLogs(readLogs, knownLogs),
    [readLogs, knownLogs],
  );
  const allLogs = readLogs === undefined || sameAsKnown ? knownLogs : readLogs;
  /** Jour ouvert dans la feuille complète (yyyy-MM-dd). */
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [choosingPause, setChoosingPause] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [view, setView] = useState<View>(start);
  useBackLayer(() => leave(() => setView(start)), view !== start);
  const desktop = useMediaQuery(DESKTOP);
  useTopOnChange(view);
  const [wholeYear, setWholeYear] = useState(false);
  const shownWeeks = desktop || wholeYear ? YEAR_WEEKS : RECENT_WEEKS;
  const today = useToday();
  const todayKey = dayKey(today);

  const { logs, byDate, stats, stateOf } = useMemo(() => {
    // Plus de filtre par habitude : la requête ne rapporte que celle-ci.
    const logs = allLogs ?? [];
    const stats = getHabitStats(habit, logs, today);
    const byDate = logsByDate(logs);
    return {
      logs,
      byDate,
      stateOf: dayStates(habit, byDate, today, stats.frozenDays),
      stats,
    };
  }, [allLogs, habit, today]);
  const heatmap = useMemo(
    () => buildYearHeatmap(habit, logs, today, shownWeeks, stats.frozenDays),
    [habit, logs, today, shownWeeks, stats],
  );
  const states = useMemo(() => new Set(heatmap.weeks.flatMap((w) => w.days.map((c) => c.state))), [heatmap]);

  const pause = pauseOn(habit, todayKey);
  const facts = habitFacts(habit, byDate, today);

  const showCalendar = () => setView('calendar');
  const options = (
    <button
      type="button"
      aria-label="Options de l’habitude"
      onClick={() => setMenu(true)}
      className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-brand-blue md:border md:border-control md:text-ink ${press}`}
    >
      <Icon name="dots" size={22} stroke={2.6} />
    </button>
  );

  const settings = (
    <div className="flex min-w-0 flex-col gap-6">
      {!desktop && <h1 className="titre break-words text-[26px] leading-tight text-ink max-[359px]:text-[23px]">{habit.name}</h1>}
      <Facts items={facts} />
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => onEdit(habit)} className={primaryButton}>
          <Icon name="pen" size={20} />
          Modifier
        </button>
        {!desktop && (
          <button type="button" onClick={showCalendar} className={secondaryButton}>
            <Icon name="calendar" size={20} />
            Voir le calendrier
          </button>
        )}
        {pause && (
          <button type="button" onClick={() => void resumeHabit(habit.id)} className={secondaryButton}>
            Reprendre
          </button>
        )}
      </div>
      {onOpenGoal && <HabitGoals habit={habit} logs={logs} today={today} onOpen={onOpenGoal} />}
    </div>
  );

  const calendar = !allLogs ? (
    <Waiting />
  ) : (
    <div className="flex min-w-0 flex-col gap-6">
      <HabitCalendar
        habit={habit}
        byDate={byDate}
        today={today}
        stateOf={stateOf}
        streak={stats.current}
        actionsOn={(date, state) => ({
          setValue: (value) => setQuantityValue(habit.id, date, value),
          choose: (choice) => chooseDay(habit, date, state, choice),
          openSheet: () => setSheetFor(dayKey(date)),
        })}
      />

      <StreakCard habit={habit} logs={logs} today={today} />

      <section className="min-w-0 rounded-card bg-surface p-4">
        <h2 className="mb-4 text-base font-bold text-ink">
          {shownWeeks === YEAR_WEEKS ? '12 derniers mois' : '6 derniers mois'}
        </h2>
        <HeatGrid habit={habit} heatmap={heatmap} todayKey={todayKey} onPick={(date) => leave(() => setSheetFor(date))} />
        <div className="mt-4 flex flex-col items-start gap-2">
          <DayLegend habit={habit} states={states} />
          {!desktop && (
            <button type="button" onClick={() => setWholeYear(!wholeYear)} className={linkButton}>
              {wholeYear ? 'Revenir à 6 mois' : 'Voir les 12 derniers mois'}
            </button>
          )}
        </div>
      </section>

      <HabitNotes logs={logs} today={today} onOpenDay={(date) => leave(() => setSheetFor(date))} />
      {!desktop && start === 'calendar' && (
        <button type="button" onClick={() => leave(() => setView('settings'))} className={`${linkButton} self-start`}>
          <Icon name="dots" size={20} stroke={2.4} />
          Paramètres de l’habitude
        </button>
      )}
    </div>
  );

  const back = view === start || desktop ? onBack : () => setView(start);
  return (
    <div>
      <BackHeader
        title={desktop || view === 'calendar' ? habit.name : ''}
        parent={view === start || desktop ? parent : habit.name}
        onBack={() => leave(back)}
      >
        {desktop || view === 'settings' ? options : undefined}
      </BackHeader>

      <div className={`${pageWidth} pb-8 pt-5 md:pt-6 ${desktop ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-start gap-10' : 'max-w-[720px]'}`}>
        {(desktop || view === 'settings') && settings}
        {(desktop || view === 'calendar') && calendar}
      </div>

      {menu && (
        <Sheet labelledBy="habitude-options" onClose={() => setMenu(false)} look="menu">
          <h2 id="habitude-options" className="sr-only">Options de l’habitude</h2>
          {!habit.archived && (
            <MenuItem
              icon={pause ? 'play' : 'pause'}
              label={pause ? 'Reprendre' : 'Mettre en pause'}
              onClick={() => {
                setMenu(false);
                if (pause) void resumeHabit(habit.id);
                else setChoosingPause(true);
              }}
            />
          )}
          {onArchive && !habit.archived && (
            <MenuItem icon="archive" label="Archiver" onClick={() => { setMenu(false); void onArchive(habit); }} />
          )}
          {onDelete && (
            <>
              <div aria-hidden="true" className="mx-3 my-1 border-t border-line" />
              <MenuItem icon="trash" label="Supprimer" danger onClick={() => { setMenu(false); setDeleting(true); }} />
            </>
          )}
        </Sheet>
      )}

      {deleting && onDelete && (
        <DeleteHabitDialog habit={habit} onConfirm={() => onDelete(habit)} onCancel={() => setDeleting(false)} />
      )}

      {sheetFor && (
        <PublicDaySheet
          habit={habit}
          log={byDate.get(sheetFor)}
          date={parseISO(sheetFor)}
          state={stateOf(parseISO(sheetFor))}
          streak={stats.current}
          onClose={() => setSheetFor(null)}
        />
      )}

      {choosingPause && (
        <PauseSheet
          habit={habit}
          today={today}
          onPick={(days) => {
            setChoosingPause(false);
            void pauseHabit(habit.id, days);
          }}
          onClose={() => setChoosingPause(false)}
        />
      )}
    </div>
  );
}
