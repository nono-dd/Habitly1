import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseISO } from 'date-fns';
import type { Goal, Habit, HabitLog, Task } from '../db/types.ts';
import { useBackLayer } from '../hooks/useBackButton.ts';
import { useDonePlace } from '../hooks/useDonePlace.ts';
import { useActiveGoals } from '../hooks/useGoals.ts';
import * as journal from '../hooks/useHabitLogs.ts';
import * as habits from '../hooks/useHabits.ts';
import { useAllMeasurements } from '../hooks/useMeasurements.ts';
import { useAllMilestones } from '../hooks/useMilestones.ts';
import { useMoments } from '../hooks/useStoredFlag.ts';
import { markTask, useTasks } from '../hooks/useTasks.ts';
import { SessionConflict } from '../hooks/timerLock.ts';
import { useToday } from '../hooks/useToday.ts';
import { dayStates } from '../lib/dayState.ts';
import { dayKey, formatDayHeader, greeting, quotaOf } from '../lib/frequency.ts';
import { linkedHabitId } from '../lib/goals.ts';
import { quotaFor } from '../lib/regularity.ts';
import { SessionDatesUnavailable } from '../lib/session.ts';
import { armTimerSound } from '../lib/sound.ts';
import { frequencyOn, isOpenDay, scanStreaks } from '../lib/streaks.ts';
import { taskGroups } from '../lib/tasks.ts';
import { todayHabitGroups } from '../lib/todayHabitGroups.ts';
import { formatNumber, isDayComplete, plural, progressPct, timerState, unitFor } from '../lib/tracking.ts';
import { trackingOn } from '../lib/versions.ts';
import { GoalCard } from './goals/GoalCard.tsx';
import { FocusSession, type TimerActions } from './habits/FocusTimer.tsx';
import { QuickEntrySheet } from './habits/QuickEntrySheet.tsx';
import { DoneHabit, HabitCard, dayTotal, quickStep, type HabitFailure, type HabitRow } from './today/HabitCard.tsx';
import { LoadingLines, TaskEditor, TasksScreen, TodayTasks } from './today/Tasks.tsx';
import { Icon } from './ui/Icon.tsx';
import { Marches } from './ui/Marches.tsx';
import { Avatar, createButton, linkButton } from './ui/kit.tsx';
import './today.css';

export type TodayView = 'today' | 'tasks' | 'history';

/** Une habitude terminée reste visible à sa place après le dernier appui. */
const SETTLE_MS = 1400;

export function Today({
  name,
  view,
  setView,
  manage,
  open,
  goal,
  goals,
  create,
  createGoal,
}: {
  name: string;
  view: TodayView;
  setView: (view: TodayView) => void;
  manage: () => void;
  open: (h: Habit, l: HabitLog[]) => void;
  goal: (g: Goal) => void;
  goals: () => void;
  create: () => void;
  createGoal: () => void;
}) {
  const today = useToday();
  const key = dayKey(today);
  const all = habits.useAllHabits();
  const logs = journal.useAllLogs();
  const tasks = useTasks();
  const active = useActiveGoals();
  const milestones = useAllMilestones();
  const measurements = useAllMeasurements();
  const [editor, setEditor] = useState<Task>();
  const [sheet, setSheet] = useState<string>();
  /** Séance au premier plan. */
  const [focused, setFocused] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [failure, setFailure] = useState<{ id: string } & HabitFailure>();
  const [failedTask, setFailedTask] = useState<string>();
  const [donePlace] = useDonePlace();
  const [moments] = useMoments();
  const [revealedDay, setRevealedDay] = useState<string>();
  useBackLayer(() => setView(view === 'history' ? 'tasks' : 'today'), view !== 'today');

  /* Terminées à l'instant : chacune garde sa place, puis glisse vers les réalisées. */
  const root = useRef<HTMLDivElement>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const timers = useRef(new Map<string, number>());
  const leaving = useRef<{ id: string; top: number } | null>(null);
  const cardOf = (id: string) =>
    [...(root.current?.querySelectorAll<HTMLElement>('[data-habit]') ?? [])].find((el) => el.dataset.habit === id);
  function settleLater(id: string) {
    window.clearTimeout(timers.current.get(id));
    setFresh((now) => new Set(now).add(id));
    timers.current.set(id, window.setTimeout(() => {
      timers.current.delete(id);
      const card = cardOf(id);
      if (card) leaving.current = { id, top: card.getBoundingClientRect().top };
      setFresh((now) => new Set([...now].filter((other) => other !== id)));
    }, SETTLE_MS));
  }
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((id) => window.clearTimeout(id));
      pending.clear();
      setFresh(new Set());
    };
  }, []);
  useLayoutEffect(() => {
    const from = leaving.current;
    leaving.current = null;
    const card = from && cardOf(from.id);
    if (!card || typeof card.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const shift = from.top - card.getBoundingClientRect().top;
    if (shift) card.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,.7,.2,1)' });
  }, [fresh]);

  const groups = useMemo(() => taskGroups(tasks ?? [], key), [tasks, key]);
  const byDate = useMemo(() => journal.groupLogDates(logs ?? []), [logs]);
  const rows = useMemo<HabitRow[]>(
    () =>
      (all ?? [])
        .filter((h) => !h.archived && isOpenDay(today, h) && dayKey(parseISO(h.createdAt)) <= key)
        .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.createdAt.localeCompare(b.createdAt))
        .map((raw) => {
          const h = { ...raw, tracking: trackingOn(raw, key) };
          const entries = byDate.get(h.id);
          const log = entries?.get(key);
          const q = quotaOf(frequencyOn(today, h)) ? quotaFor(h, entries, today, today) : null;
          return { h, log, done: isDayComplete(h, log), q };
        }),
    [all, byDate, today, key],
  );
  const fixed = rows.filter((r) => !r.q);
  const completed = fixed.filter((r) => r.done).length;
  const revealed = revealedDay === key;
  const habitGroups = useMemo(() => {
    const byId = new Map(rows.map((r) => [r.h.id, r]));
    const placed = todayHabitGroups(rows.map((r) => ({ ...r, done: r.done && !fresh.has(r.h.id) })), donePlace, moments, revealed);
    return { ...placed, groups: placed.groups.map((g) => ({ ...g, rows: g.rows.map((r) => byId.get(r.h.id)!) })) };
  }, [rows, fresh, donePlace, moments, revealed]);
  const selected = rows.find((r) => r.h.id === sheet);
  const inFocus = rows.find((r) => r.h.id === focused);
  const taskTotal = groups.done.length + groups.pending.length;

  /** Un geste ailleurs n'efface pas ce qu'une autre carte demande encore. */
  const clearFailure = (id: string) => setFailure((now) => (now?.id === id ? undefined : now));

  /** Un seul geste à la fois ; un refus se dit sur la carte, et rien n'y change. */
  async function run(row: HabitRow, action: () => Promise<unknown>, refused: string, settles = false) {
    if (busy) return;
    const { id } = row.h;
    setBusy(id);
    clearFailure(id);
    try {
      await action();
      if (settles && !row.q) settleLater(id);
    } catch (error) {
      setFailure({
        id,
        ...(error instanceof SessionDatesUnavailable
          ? { text: error.message }
          : { text: refused, retry: { label: 'Réessayer', run: () => void run(row, action, refused, settles) } }),
      });
    } finally {
      setBusy(undefined);
    }
  }
  const unchanged = (row: HabitRow) =>
    `L’appareil n’a pas pu enregistrer ce changement. L’habitude reste ${row.done ? 'réalisée' : 'à faire'}.`;

  /** Démarre le chronomètre. S'il y a une autre session dans la liste, on propose de l'enregistrer d'abord. */
  async function start(row: HabitRow) {
    if (busy) return;
    const { id } = row.h;
    armTimerSound(); // geste utilisateur : débloque l'audio pour la sonnerie de fin
    setBusy(id);
    clearFailure(id);
    try {
      await habits.startTimer(id);
      setFocused(id);
    } catch (error) {
      const other = error instanceof SessionConflict ? rows.find((r) => r.h.id !== id && timerState(r.h) !== 'idle') : undefined;
      if (other) {
        setFailure({
          id,
          question: true,
          text: 'Une autre session est déjà ouverte. Elle sera enregistrée avant de démarrer celle-ci.',
          retry: { label: 'Enregistrer et démarrer', run: () => void replace(row, other) },
          onClose: () => setFailure(undefined),
        });
      } else {
        setFailure({
          id,
          text: error instanceof SessionConflict ? error.message : 'L’appareil n’a pas pu démarrer la session.',
          retry: { label: 'Réessayer', run: () => void start(row) },
          onClose: () => setFailure(undefined),
        });
      }
    } finally {
      setBusy(undefined);
    }
  }
  /** On ne démarre rien avant d'avoir sauvé la première. */
  async function replace(row: HabitRow, other: HabitRow) {
    setBusy(row.h.id);
    try {
      await habits.stopTimer(other.h.id);
    } catch {
      setBusy(undefined);
      setFailure({
        id: row.h.id,
        text: 'L’autre session n’a pas pu être enregistrée sur l’appareil. Elle reste ouverte, et celle-ci n’a pas démarré.',
        retry: { label: 'Réessayer', run: () => void replace(row, other) },
        onClose: () => setFailure(undefined),
      });
      return;
    }
    setBusy(undefined);
    await start(row);
  }

  const sessionOf = (row: HabitRow): TimerActions => ({
    pause: () => void run(row, () => habits.pauseTimer(row.h.id), 'L’appareil n’a pas pu mettre la session en pause.'),
    resume: () => { armTimerSound(); void run(row, () => habits.resumeTimer(row.h.id), 'L’appareil n’a pas pu reprendre la session.'); },
    stop: () =>
      void run(row, () => habits.stopTimer(row.h.id), `L’appareil n’a pas pu enregistrer la session. Ton total de ${dayTotal(row)} est conservé.`, true),
    cancel: () => void run(row, () => habits.cancelTimer(row.h.id), 'L’appareil n’a pas pu annuler la session. Elle reste ouverte.'),
  });

  function act(row: HabitRow) {
    const { h, log } = row;
    const t = h.tracking;
    const plus = quickStep(h);
    if (t.type === 'BOOLEAN') void run(row, () => journal.toggleCheckin(h.id, today), unchanged(row), true);
    else if (t.type === 'QUANTITY' && plus) {
      const total = log?.value ?? 0;
      void run(
        row,
        () => journal.addQuantityValue(h.id, today, plus),
        `L’appareil n’a pas pu enregistrer ${formatNumber(plus)} ${unitFor(plus, t.unit)}. ` +
          (total ? `Ton total de ${formatNumber(total)} ${unitFor(total, t.unit)} est conservé.` : 'Rien n’a changé.'),
        true,
      );
    } else if (t.type === 'QUANTITY') void start(row);
    else setSheet(h.id);
  }

  async function mark(task: Task) {
    if (busy) return;
    setBusy(task.id);
    setFailedTask(undefined);
    try {
      await markTask(task.id, task.completedOn ? null : key);
    } catch {
      setFailedTask(task.id);
    } finally {
      setBusy(undefined);
    }
  }
  const taskActions = { busy, failed: failedTask, onMark: (t: Task) => void mark(t), onEdit: setEditor };
  const taskSheet = editor && <TaskEditor task={editor} initial={null} close={() => setEditor(undefined)} />;

  if (view !== 'today') {
    return (
      <>
        <TasksScreen
          groups={tasks && groups}
          history={view === 'history'}
          onHistory={() => setView('history')}
          onBack={() => setView(view === 'history' ? 'tasks' : 'today')}
          {...taskActions}
        />
        {taskSheet}
      </>
    );
  }

  const habitsReady = all && logs;
  const share = (r: HabitRow) => (r.done ? 1 : progressPct(r.h.tracking, r.log?.value) / 100);
  const allDone = fixed.length > 0 && completed === fixed.length;
  return (
    <div className="today" ref={root}>
      <header>
        <div className="salut">
          <h1 className="titre">
            {[greeting(today), name].filter(Boolean).join(' ')}
          </h1>
          <p>{formatDayHeader(today)}</p>
        </div>
        <Avatar />
        {!(all?.length === 0 && tasks && !taskTotal) && <div className="compteurs">
          <div>
            <span>Habitudes</span>
            <strong>
              {!habitsReady ? 'Chargement…' : fixed.length ? `${plural(completed, 'réalisée')} sur ${fixed.length}` : 'Aucune prévue'}
            </strong>
            {habitsReady && <Marches fills={fixed.map(share).sort((a, b) => b - a)} jump={allDone && fresh.size > 0} />}
          </div>
          <div>
            <span>Tâches</span>
            <strong>
              {!tasks
                ? 'Chargement…'
                : taskTotal === 0
                  ? 'Aucune à faire'
                  : `${groups.pending.length} à faire${groups.done.length ? `, ${plural(groups.done.length, 'terminée')}` : ''}`}
            </strong>
            {tasks && <Marches fills={Array.from({ length: taskTotal }, (_, i) => (i < groups.done.length ? 1 : 0))} />}
          </div>
        </div>}
      </header>
      <div className="todaygrid">
        <section>
          <div className="sectiontitle">
            <h2 className="titre">Mes habitudes</h2>
            {all?.length !== 0 && <button className={linkButton} onClick={manage}>Gérer</button>}
          </div>
          {!habitsReady ? (
            <LoadingLines>Chargement des habitudes…</LoadingLines>
          ) : !all.some((h) => !h.archived) ? (
            <div className="rounded-card bg-surface p-5">
              <h3 className="text-[17px] font-bold text-ink">Ta première habitude apparaîtra ici</h3>
              <p className="mt-1 text-base text-ink">Choisis un geste simple, que tu peux faire dès aujourd’hui.</p>
              <button className={`${createButton} mt-4 w-full`} onClick={create}>Créer ma première habitude</button>
            </div>
          ) : !rows.length ? (
            <div className="ts">
              <p className="px-4 pb-1 pt-4 text-base font-semibold">Aucune habitude prévue aujourd’hui</p>
              <button className="tp" onClick={create}>
                <Icon name="plus" size={24} />
                Ajouter une habitude
              </button>
            </div>
          ) : (
            <>
              {allDone && !fresh.size && !habitGroups.groups.some((g) => g.key !== 'done' && g.rows.length) && (
                <p className="mb-3 rounded-[20px] bg-surface px-4 py-4 text-base font-semibold">C’est fait pour aujourd’hui.</p>
              )}
              {habitGroups.groups.map((group) => (
                <div key={group.key} role={group.label ? 'group' : undefined} aria-label={group.label}>
                  {group.label && (
                    <h3 className="mb-2 mt-4 text-base font-semibold text-ink">
                      {group.label}
                      {group.key === 'done' && <span className="font-normal text-muted"> {group.rows.length}</span>}
                    </h3>
                  )}
                  <ul className={`lh ${group.key === 'done' ? 'petit' : ''}`}>
                    {group.rows.map((row) =>
                      group.key === 'done' ? (
                        <DoneHabit key={row.h.id} row={row} busy={busy === row.h.id} onOpen={() => setSheet(row.h.id)} onUncheck={() => act(row)} />
                      ) : (
                        <HabitCard
                          key={row.h.id}
                          row={row}
                          busy={busy === row.h.id}
                          fresh={fresh.has(row.h.id)}
                          failure={failure?.id === row.h.id ? failure : undefined}
                          onOpen={() => setSheet(row.h.id)}
                          onAct={() => act(row)}
                          session={sessionOf(row)}
                          onFocus={() => setFocused(row.h.id)}
                        />
                      ),
                    )}
                  </ul>
                </div>
              ))}
              {rows.length === 1 && logs.length === 0 && quickStep(rows[0]!.h) > 0 && (
                <p className="mt-3 text-base text-muted">Appuie sur +{formatNumber(quickStep(rows[0]!.h))} à chaque fois que tu avances.</p>
              )}
              {habitGroups.hiddenCount > 0 && (
                <button type="button" className={`${linkButton} mt-2`} aria-expanded={revealed} onClick={() => setRevealedDay(revealed ? undefined : key)}>
                  {revealed ? 'Masquer' : 'Afficher'} {habitGroups.hiddenCount === 1 ? 'l’habitude faite' : `les ${habitGroups.hiddenCount} habitudes faites`}
                </button>
              )}
            </>
          )}
        </section>
        <section>
          <div className="sectiontitle">
            <h2 className="titre">Mes tâches</h2>
            <button className={linkButton} aria-label="Tout voir, tâches" onClick={() => setView('tasks')}>Tout voir</button>
          </div>
          {!tasks ? <LoadingLines>Chargement des tâches…</LoadingLines> : <TodayTasks groups={groups} {...taskActions} />}
        </section>
        <section className="goals">
          <div className="sectiontitle">
            <h2 className="titre">Mes objectifs</h2>
            <button className={linkButton} aria-label="Tout voir, objectifs" onClick={goals}>Tout voir</button>
          </div>
          {!active || !habitsReady || !milestones || !measurements ? (
            <LoadingLines>Chargement des objectifs…</LoadingLines>
          ) : active.length === 0 ? (
            <div className="ts">
              <p className="px-4 pb-1 pt-4 text-base font-semibold">Aucun objectif pour l’instant</p>
              <button className="tp" onClick={createGoal}>
                <Icon name="plus" size={24} />
                Créer un objectif
              </button>
            </div>
          ) : (
            <div className="goalgrid">
              {active.slice(0, 2).map((g) => {
                const habit = all.find((h) => h.id === linkedHabitId(g));
                return (
                  <GoalCard
                    key={g.id}
                    goal={g}
                    onOpen={() => goal(g)}
                    context={{
                      today,
                      habit,
                      habitLogs: habit ? Array.from(byDate.get(habit.id)?.values() ?? []) : [],
                      milestones: milestones.filter((m) => m.goalId === g.id),
                      measurements: measurements.filter((m) => m.goalId === g.id),
                    }}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>
      {taskSheet}
      {inFocus && (
        <FocusSession
          key={inFocus.h.id}
          habit={inFocus.h}
          log={inFocus.log}
          busy={busy === inFocus.h.id}
          error={failure?.id === inFocus.h.id ? failure.text : undefined}
          actions={sessionOf(inFocus)}
          onClose={() => setFocused(undefined)}
        />
      )}
      {selected && (
        <QuickEntrySheet
          habit={selected.h}
          todayLog={selected.log}
          forDate={today}
          day={(() => {
            const entries = byDate.get(selected.h.id) ?? new Map<string, HabitLog>();
            const scan = scanStreaks(selected.h, [...entries.values()], today);
            return {
              state: dayStates(selected.h, entries, today, scan.frozenDays)(today),
              streak: scan.current,
              onChoose: (choice) => habits.setDay(selected.h.id, today, choice),
            };
          })()}
          onClose={() => setSheet(undefined)}
          onOpenHabit={() => {
            const raw = all?.find((h) => h.id === selected.h.id) ?? selected.h;
            setSheet(undefined);
            open(raw, Array.from(byDate.get(raw.id)?.values() ?? []));
          }}
          actions={{
            setQuantityValue: (v, n) => journal.setQuantityValue(selected.h.id, today, v, n),
            setNote: (n) => journal.setNote(selected.h.id, today, n),
            toggleChecklistItem: (i) => journal.toggleChecklistItem(selected.h.id, today, i),
            startTimer: () => habits.startTimer(selected.h.id),
            pauseTimer: () => habits.pauseTimer(selected.h.id),
            resumeTimer: () => habits.resumeTimer(selected.h.id),
            cancelTimer: () => habits.cancelTimer(selected.h.id),
            stopTimer: (n) => habits.stopTimer(selected.h.id, n),
          }}
        />
      )}
    </div>
  );
}
