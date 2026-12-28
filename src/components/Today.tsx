import { useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog, Goal, Task } from '../db/types.ts';
import { useToday } from '../hooks/useToday.ts';
import { useDonePlace } from '../hooks/useDonePlace.ts';
import { useMoments } from '../hooks/useStoredFlag.ts';
import { todayHabitGroups } from '../lib/todayHabitGroups.ts';
import { useBeforeUnloadGuard } from '../hooks/useUnsavedGuard.ts';
import { useTasks, saveTask, markTask, deleteTask } from '../hooks/useTasks.ts';
import { taskGroups } from '../lib/tasks.ts';
import { useActiveGoals } from '../hooks/useGoals.ts';
import { useAllMeasurements } from '../hooks/useMeasurements.ts';
import { useAllMilestones } from '../hooks/useMilestones.ts';
import { goalFacts, goalProgress, linkedHabitId } from '../lib/goals.ts';
import * as habits from '../hooks/useHabits.ts';
import * as journal from '../hooks/useHabitLogs.ts';
import { trackingOn } from '../lib/versions.ts';
import { dayKey, formatDayHeader, greeting, quotaOf } from '../lib/frequency.ts';
import { frequencyOn, isOpenDay } from '../lib/streaks.ts';
import { quotaFor } from '../lib/regularity.ts';
import { formatProgress, isDayComplete, progressPct, quickAmounts, timerState } from '../lib/tracking.ts';
import { Icon } from './ui/Icon.tsx';
import { Sheet } from './ui/Sheet.tsx';
import { Logo } from './ui/Logo.tsx';
import { primaryButton, secondaryButton, inputClass, Segmented } from './ui/kit.tsx';
import { ConfirmDialog } from './ui/ConfirmDialog.tsx';
import { QuickEntrySheet } from './habits/QuickEntrySheet.tsx';
import './today.css';

export function Panel({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const titleId = useId();
  return (
    <Sheet labelledBy={titleId} onClose={close}>
      <div className="flex flex-col gap-4 p-5 text-ink">
        <div className="flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-xl font-bold">
            {title}
          </h2>
          <button aria-label="Fermer" onClick={close} className="size-12 shrink-0 text-2xl">
            ×
          </button>
        </div>
        {children}
      </div>
    </Sheet>
  );
}

export function TaskEditor({
  task,
  initial,
  close,
}: {
  task?: Task | undefined;
  initial: string | null;
  close: () => void;
}) {
  const [name, setName] = useState(task?.name ?? '');
  const [date, setDate] = useState(task ? (task.date ?? '') : (initial ?? ''));
  const today = dayKey(useToday());
  const [dateMode, setDateMode] = useState<'today' | 'other' | 'none'>(() => date === today ? 'today' : date ? 'other' : 'none');
  const [note, setNote] = useState(task?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<'remove' | 'discard' | null>(null);
  const dirty = name !== (task?.name ?? '') || note !== (task?.note ?? '') || date !== (task ? (task.date ?? '') : (initial ?? '')) || (dateMode === 'other' && !date);
  useBeforeUnloadGuard(dirty || busy);
  const cancel = () => {
    if (busy || confirmation) return;
    if (!dirty) close();
    else setConfirmation('discard');
  };
  async function submit() {
    if (busy) return;
    if (!name.trim()) {
      setError('Donne un nom à ta tâche.');
      return;
    }
    if (dateMode === 'other' && !date) { setError('Choisis une date.'); return; }
    setBusy(true);
    try {
      await saveTask(name, date || null, note, task?.id);
      close();
    } catch {
      setError('Enregistrement impossible. Ta saisie est conservée. Réessaie.');
      setBusy(false);
    }
  }
  return (
    <>
    <Panel
      title={task ? 'Modifier la tâche' : 'Nouvelle tâche'}
      close={cancel}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
            <label>
              Nom de la tâche
              <input
                autoFocus
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="flex flex-col gap-2" role="group" aria-label="Date">
              <span className="text-sm font-semibold">Date</span>
              <Segmented options={[{value:'today',label:"Aujourd'hui"},{value:'other',label:'Autre date'},{value:'none',label:'Sans date'}] as const} value={dateMode} onChange={mode=>{setDateMode(mode);setDate(mode==='today'?today:mode==='none'?'':date);setError('')}} />
              {dateMode === 'other' && <label>Autre date<input
                className={inputClass}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              /></label>}
            </div>
            <details open={!!task?.note}>
              <summary className="cursor-pointer text-action-link">Note (facultatif)</summary>
              <textarea
                aria-label="Note"
                className={inputClass + ' min-h-24'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </details>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        <button disabled={busy} className={primaryButton}>
          {busy ? 'Enregistrement…' : task ? 'Enregistrer' : 'Ajouter'}
        </button>
        <button
          type="button"
          className={secondaryButton}
          onClick={cancel}
        >
          Annuler
        </button>
        {task && (
          <button type="button" disabled={busy} className="min-h-12 text-danger" onClick={() => setConfirmation('remove')}>
            Supprimer la tâche
          </button>
        )}
      </form>
    </Panel>
    {confirmation === 'remove' && task && <ConfirmDialog title="Supprimer cette tâche ?" message={`${task.name} et sa note seront effacées de cet appareil.`} confirmLabel="Supprimer" cancelLabel="Garder" destructive onConfirm={async()=>{await deleteTask(task.id);close()}} onCancel={()=>setConfirmation(null)} />}
    {confirmation === 'discard' && <ConfirmDialog title="Quitter sans enregistrer ?" message="Tes modifications ne seront pas enregistrées." confirmLabel="Quitter" cancelLabel="Rester" onConfirm={close} onCancel={()=>setConfirmation(null)} />}
    </>
  );
}

function QuickTask({ date }: { date: string | null }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  useBeforeUnloadGuard(!!draft?.trim() || saving);
  const returnFocus = useRef(false);
  if (draft === null)
    return (
      <button ref={(element) => {
        if (element && returnFocus.current) {
          returnFocus.current = false;
          element.focus({ preventScroll: true });
        }
      }} className="taskadd" onClick={() => setDraft('')}>
        <Icon name="plus" /> Ajouter une tâche
      </button>
    );
  const reset = () => {
    returnFocus.current = true;
    setDraft(null);
    setFailed(false);
  };
  async function submit(name: string) {
    if (saving || !name.trim()) return;
    setSaving(true);
    try {
      await saveTask(name, date, '');
      reset();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form
      className="grid gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(draft);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !saving) {
          e.stopPropagation();
          reset();
        }
      }}
    >
      <label>
        Nom de la tâche
        <input
          className={inputClass}
          autoFocus
          required
          disabled={saving}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setFailed(false);
          }}
        />
      </label>
      <small>{date ? 'Prévue aujourd’hui' : 'Sans date'}</small>
      {failed && (
        <p role="alert" className="text-danger">
          Enregistrement impossible. Ta saisie est conservée.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={primaryButton} disabled={saving || !draft.trim()}>
          {saving ? 'Enregistrement…' : failed ? 'Réessayer' : 'Ajouter'}
        </button>
        <button type="button" className={secondaryButton} disabled={saving} onClick={reset}>
          Annuler
        </button>
      </div>
    </form>
  );
}

function Steps({ pct }: { pct: number }) {
  return (
    <span className="steps" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} style={{ height: 28 + i * 8 + '%' }}>
          <b style={{ height: Math.min(100, Math.max(0, pct * 10 - i * 100)) + '%' }} />
        </i>
      ))}
    </span>
  );
}

export function Today({
  name,
  manage,
  open,
  goal,
  goals,
  personal,
  create,
}: {
  name: string;
  manage: () => void;
  open: (h: Habit, l: HabitLog[]) => void;
  goal: (g: Goal) => void;
  goals: () => void;
  personal: () => void;
  create: () => void;
}) {
  const today = useToday(),
    key = dayKey(today);
  const all = habits.useAllHabits(),
    logs = journal.useAllLogs(),
    tasks = useTasks(),
    active = useActiveGoals();
  const milestones = useAllMilestones(),
    measurements = useAllMeasurements();
  const [editor, setEditor] = useState<Task>();
  const [full, setFull] = useState(false);
  const [sheet, setSheet] = useState<string>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [donePlace] = useDonePlace();
  const [moments] = useMoments();
  const [revealedDay, setRevealedDay] = useState<string>();
  async function run(id: string, action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(id);
    setError('');
    try {
      await action();
    } catch {
      setError('Modification non enregistrée. Réessaie sur cet appareil.');
    } finally {
      setBusy('');
    }
  }
  const groups = useMemo(() => taskGroups(tasks ?? [], key), [tasks, key]);
  const byDate = useMemo(() => journal.groupLogDates(logs ?? []), [logs]);
  const rows = useMemo(() => (all ?? [])
    .filter((h) => !h.archived && isOpenDay(today, h) && dayKey(parseISO(h.createdAt)) <= key)
    .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.createdAt.localeCompare(b.createdAt))
    .map((raw) => {
      const h = { ...raw, tracking: trackingOn(raw, key) };
      const entries = byDate.get(h.id),
        log = entries?.get(key);
      const done = isDayComplete(h, log);
      const q = quotaOf(frequencyOn(today, h)) ? quotaFor(h, entries, today, today) : null;
      return { h, log, done, q };
      }), [all, byDate, today, key]);
  const fixed = rows.filter((r) => !r.q),
    completed = fixed.filter((r) => r.done).length;
  const revealed = revealedDay === key;
  const habitGroups = useMemo(() => todayHabitGroups(rows, donePlace, moments, revealed), [rows, donePlace, moments, revealed]);
  const selected = rows.find((r) => r.h.id === sheet)?.h;
  const taskRow = (t: Task) => (
    <div className="taskrow" key={t.id}>
      <label>
        <input
          type="checkbox"
          aria-label={t.name}
          checked={!!t.completedOn}
          disabled={!!busy}
          onChange={() => void run(t.id, () => markTask(t.id, t.completedOn ? null : key))}
        />
      </label>
      <button onClick={() => setEditor(t)}>
        <span className={t.completedOn ? 'line-through text-muted' : ''}>{t.name}</span>
        {!t.completedOn && t.date && t.date !== key && (
          <small>
            {t.date === dayKey(subDays(today, 1))
              ? 'Prévue hier'
              : format(parseISO(t.date), 'd MMM yyyy', { locale: fr })}
          </small>
        )}
        {t.completedOn && t.completedOn !== key && (
          <small>{format(parseISO(t.completedOn), 'd MMM yyyy', { locale: fr })}</small>
        )}
      </button>
    </div>
  );
  const list = (
    <div className="tasklist">
      {full
        ? (
            [
              ['À reprendre', groups.overdue],
              ['Aujourd’hui', groups.due],
              ['À venir', groups.later],
              ['Sans date', groups.undated],
            ] as const
          ).map(
            ([label, items]) =>
              items.length > 0 && (
                <div key={label}>
                  <h3>{label}</h3>
                  {items.map(taskRow)}
                </div>
              ),
          )
        : groups.pending.map(taskRow)}
      {!full && !groups.pending.length && (
        <p className="p-4">
          {groups.done.length ? 'Tout est fait pour aujourd’hui' : 'Rien de prévu aujourd’hui'}
        </p>
      )}
      <QuickTask date={full ? null : key} />
      {groups.done.length > 0 && (
        <details open={groups.done.length <= 3}>
          <summary>Terminées aujourd’hui ({groups.done.length})</summary>
          {groups.done.map(taskRow)}
        </details>
      )}
      {full && groups.past.length > 0 && (
        <details>
          <summary>Historique ({groups.past.length})</summary>
          {groups.past.map(taskRow)}
        </details>
      )}
    </div>
  );
  return (
    <div className="today">
      <header>
        <div>
          <Logo onBlue className="mb-5 w-24 md:hidden" />
          <h1>
            {greeting(today)} {name}
          </h1>
          <p>{formatDayHeader(today)}</p>
        </div>
        <button className="avatar" aria-label="Menu personnel" onClick={personal}>
          {name.slice(0, 1).toUpperCase()}
        </button>
        <div className="summaryline">
          <div>
            Habitudes<strong>{!all || !logs ? 'Chargement…' : fixed.length ? completed + ' sur ' + fixed.length : 'Aucune prévue'}</strong>
            {all && logs && <Steps pct={fixed.length ? (100 * completed) / fixed.length : 0} />}
          </div>
          <div>
            Tâches
            <strong>
              {!tasks ? 'Chargement…' : `${groups.pending.length} à faire`}
              {tasks && groups.done.length > 0 &&
                ' · ' + groups.done.length + ' terminée' + (groups.done.length > 1 ? 's' : '')}
            </strong>
            {tasks && <Steps
              pct={(100 * groups.done.length) / Math.max(1, groups.done.length + groups.pending.length)}
            />}
          </div>
        </div>
      </header>
      {error && !full && (
        <p role="alert" className="p-4 text-danger">
          {error}
        </p>
      )}
      <div className="todaygrid">
        <section>
          <div className="sectiontitle">
            <h2>Mes habitudes</h2>
            <button onClick={manage}>Gérer</button>
          </div>
          {!all || !logs ? (
            <p>Chargement…</p>
          ) : !rows.length ? (
            <button className="taskadd rounded-card bg-surface" onClick={create}>
              + Ajouter une habitude
            </button>
          ) : (
            <>
            {habitGroups.groups.map(group => <div key={group.key} role={group.label ? 'group' : undefined} aria-label={group.label}>
              {group.label && <h3 className="mb-2 mt-4 text-sm font-bold text-ink">{group.label}</h3>}
              {group.rows.map(({ h, log, done, q }) => {
              const t = h.tracking,
                v = log?.value ?? 0;
              const pct = q
                ? q.adjustedQuota
                  ? Math.min(100, (100 * q.eligibleCompleted) / q.adjustedQuota)
                  : 0
                : done
                  ? 100
                  : progressPct(t, v);
              const timer = t.type === 'QUANTITY' && t.inputMode === 'timer';
              const plus = t.type === 'QUANTITY' && !timer ? (quickAmounts(t.target, t.unit)[1] ?? 1) : 0;
              const target = t.type === 'QUANTITY' ? t.target : t.type === 'CHECKLIST' ? t.items.length : 0;
              const delta = Number((v - target).toFixed(6));
              const extra =
                delta > 0
                  ? ' · ' + delta.toLocaleString('fr-FR') + ' de plus'
                  : done
                    ? ' · Réalisée'
                    : v
                      ? ' · Encore ' + (-delta).toLocaleString('fr-FR')
                      : ' · À faire';
              const info = q
                ? q.adjustedQuota
                  ? q.eligibleCompleted +
                    '/' +
                    q.adjustedQuota +
                    (q.adjustedQuota === 1 ? ' jour' : ' jours') +
                    (q.civilDays === 7 ? ' cette semaine' : ' ce mois-ci')
                  : 'Période non évaluée'
                : t.type === 'BOOLEAN'
                  ? done
                    ? 'Réalisée'
                    : 'À faire'
                  : formatProgress(h, v) + extra;
              return (
                <div
                  className="habitrow"
                  key={h.id}
                  style={{ background: 'linear-gradient(to right,#2fe38c ' + pct + '%,white ' + pct + '%)' }}
                >
                  <button
                    className="habitlabel"
                    onClick={() => open(h, Array.from(byDate.get(h.id)?.values() ?? []))}
                  >
                    <Icon name={h.icon} size={23} />
                    <span>
                      <strong>{h.name}</strong>
                      <small>
                        {done && !q && t.type !== 'BOOLEAN' ? '✓ ' : ''}
                        {info}
                      </small>
                      {q && t.type !== 'BOOLEAN' && <small>{formatProgress(h, v) + extra}</small>}
                      {timer && timerState(h) !== 'idle' && (
                        <small>{timerState(h) === 'paused' ? 'En pause' : 'Session en cours'}</small>
                      )}
                      {q && <small>{done ? '✓ Fait aujourd’hui' : 'Aujourd’hui, si tu veux'}</small>}
                    </span>
                  </button>
                  <button
                    className={'fast ' + (done && t.type === 'BOOLEAN' ? 'checked' : '')}
                    disabled={!!busy}
                    aria-label={
                      (plus
                        ? 'Ajouter ' + plus
                        : t.type === 'BOOLEAN'
                          ? done
                            ? 'Décocher'
                            : 'Cocher'
                          : 'Saisir') +
                      ' · ' +
                      h.name
                    }
                    onClick={() => {
                      if (t.type === 'BOOLEAN') void run(h.id, () => journal.toggleCheckin(h.id, today));
                      else if (plus) void run(h.id, () => journal.addQuantityValue(h.id, today, plus));
                      else setSheet(h.id);
                    }}
                  >
                    {plus ? (
                      '+' + plus.toLocaleString('fr-FR')
                    ) : (
                      <Icon
                        name={
                          timer
                            ? timerState(h) === 'idle'
                              ? 'play'
                              : 'list'
                            : t.type === 'CHECKLIST'
                              ? 'list'
                              : 'check'
                        }
                      />
                    )}
                  </button>
                  {plus > 0 && (
                    <button
                      className="adjust"
                      aria-label={'Corriger · ' + h.name}
                      onClick={() => setSheet(h.id)}
                    >
                      …
                    </button>
                  )}
                </div>
              );
            })}
            </div>)}
            {habitGroups.hiddenCount > 0 && <button type="button" className="taskadd rounded-card bg-surface" aria-expanded={revealed} onClick={() => setRevealedDay(revealed ? undefined : key)}>
              {revealed ? 'Masquer' : 'Afficher'} {habitGroups.hiddenCount === 1 ? "l'habitude faite" : `les ${habitGroups.hiddenCount} habitudes faites`}
            </button>}
            </>
          )}
        </section>
        <section>
          <div className="sectiontitle">
            <h2>Mes tâches</h2>
            <button onClick={() => setFull(true)}>Tout voir</button>
          </div>
          {!tasks ? <p>Chargement…</p> : !full && list}
        </section>
        <section className="goals">
          <div className="sectiontitle">
            <h2>Mes objectifs</h2>
            <button onClick={goals}>Tout voir</button>
          </div>
          <div>
            {(!active || !all || !logs || !milestones || !measurements) ? <p>Chargement…</p> : active.slice(0, 2).map((g) => {
              const habit = all?.find((h) => h.id === linkedHabitId(g));
              const context = {
                today,
                habit,
                habitLogs: habit ? Array.from(byDate.get(habit.id)?.values() ?? []) : [],
                milestones: (milestones ?? []).filter((m) => m.goalId === g.id),
                measurements: (measurements ?? []).filter((m) => m.goalId === g.id),
              };
              const pct = goalProgress(g, context);
              return (
                <button key={g.id} className="goalcard" onClick={() => goal(g)}>
                  <strong>
                    {g.title}
                    <Icon name="chevronRight" />
                  </strong>
                  <span>
                    <b>{g.tracking.type==='QUALITATIVE'&&!goalFacts(g,context)?'—':Math.round(pct)+' %'}</b>
                    {g.tracking.type==='QUALITATIVE'&&!goalFacts(g,context)?null:<Steps pct={pct} />}
                  </span>
                  {goalFacts(g, context)}
                </button>
              );
            })}
            {active?.length === 0 && (
              <button className="taskadd rounded-card bg-surface" onClick={goals}>
                Voir mes objectifs
              </button>
            )}
          </div>
        </section>
      </div>
      {full && !editor && (
        <Panel title="Toutes les tâches" close={() => setFull(false)}>
          {error && <p role="alert">{error}</p>}
          {list}
        </Panel>
      )}
      {editor && <TaskEditor task={editor} initial={full ? null : key} close={() => setEditor(undefined)} />}
      {selected && (
        <QuickEntrySheet
          habit={selected}
          todayLog={byDate.get(selected.id)?.get(key)}
          forDate={today}
          onClose={() => setSheet(undefined)}
          actions={{
            addQuantityValue: (v, n) => journal.addQuantityValue(selected.id, today, v, n),
            setQuantityValue: (v, n) => journal.setQuantityValue(selected.id, today, v, n),
            setNote: (n) => journal.setNote(selected.id, today, n),
            toggleChecklistItem: (i) => journal.toggleChecklistItem(selected.id, today, i),
            startTimer: () => habits.startTimer(selected.id),
            pauseTimer: () => habits.pauseTimer(selected.id),
            resumeTimer: () => habits.resumeTimer(selected.id),
            cancelTimer: () => habits.cancelTimer(selected.id),
            stopTimer: (n) => habits.stopTimer(selected.id, n),
          }}
        />
      )}
    </div>
  );
}
