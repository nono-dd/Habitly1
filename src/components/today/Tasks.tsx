import { useId, useRef, useState, type ReactNode } from 'react';
import { subDays } from 'date-fns';
import type { Task } from '../../db/types.ts';
import { deleteTask, saveTask } from '../../hooks/useTasks.ts';
import { useToday } from '../../hooks/useToday.ts';
import { useBeforeUnloadGuard } from '../../hooks/useUnsavedGuard.ts';
import { dayKey, longDay } from '../../lib/frequency.ts';
import type { taskGroups } from '../../lib/tasks.ts';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { Icon } from '../ui/Icon.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import {
  BackHeader,
  Field,
  FieldError,
  IconButton,
  Segmented,
  inputClass,
  linkButton,
  pageWidth,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';

type Groups = ReturnType<typeof taskGroups>;

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function TaskEditor({
  task,
  initial,
  close,
}: {
  task?: Task | undefined;
  initial: string | null;
  close: () => void;
}) {
  const startDate = task ? (task.date ?? '') : (initial ?? '');
  const [name, setName] = useState(task?.name ?? '');
  const [date, setDate] = useState(startDate);
  const today = dayKey(useToday());
  const [dateMode, setDateMode] = useState<'today' | 'other' | 'none'>(() => (date === today ? 'today' : date ? 'other' : 'none'));
  const [note, setNote] = useState(task?.note ?? '');
  const [noteOpen, setNoteOpen] = useState(!!task?.note);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ on: 'name' | 'date' | 'save'; text: string }>();
  const [confirmation, setConfirmation] = useState<'remove' | 'discard' | null>(null);
  const titleId = useId();
  const dirty = name !== (task?.name ?? '') || note !== (task?.note ?? '') || date !== startDate || (dateMode === 'other' && !date);
  useBeforeUnloadGuard(dirty || busy);
  const cancel = () => {
    if (busy || confirmation) return;
    if (!dirty) close();
    else setConfirmation('discard');
  };
  async function submit() {
    if (busy) return;
    if (!name.trim()) return setProblem({ on: 'name', text: 'Donne un nom à ta tâche.' });
    if (dateMode === 'other' && !date) return setProblem({ on: 'date', text: 'Choisis une date.' });
    setBusy(true);
    setProblem(undefined);
    try {
      await saveTask(name, date || null, note, task?.id);
      close();
    } catch {
      setProblem({ on: 'save', text: 'L’appareil n’a pas pu enregistrer cette tâche. Ta saisie est conservée.' });
      setBusy(false);
    }
  }
  const error = (on: string) => (problem?.on === on ? problem.text : undefined);
  return (
    <>
      <Sheet labelledBy={titleId} onClose={cancel}>
        <div className="mb-5 flex items-start gap-3">
          <h2 id={titleId} className="titre min-w-0 flex-1 text-[22px] leading-tight text-ink">
            {task ? 'Modifier la tâche' : 'Nouvelle tâche'}
          </h2>
          <IconButton icon="x" label="Fermer" onClick={cancel} className="-mr-2.5 -mt-2.5 text-ink hover:bg-pressed" />
        </div>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field label="Nom de la tâche" htmlFor="tache-nom" error={error('name')}>
            <input
              id="tache-nom"
              autoFocus
              className={inputClass}
              value={name}
              aria-invalid={!!error('name')}
              aria-describedby={error('name') && 'tache-nom-erreur'}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <div role="group" aria-label="Date">
            <div className="mb-2 text-sm font-semibold text-ink">Date</div>
            <Segmented
              options={[{ value: 'today', label: 'Aujourd’hui' }, { value: 'other', label: 'Autre date' }, { value: 'none', label: 'Sans date' }] as const}
              value={dateMode}
              onChange={(mode) => {
                setDateMode(mode);
                setDate(mode === 'today' ? today : mode === 'none' ? '' : date);
                setProblem(undefined);
              }}
            />
          </div>
          {dateMode === 'other' && (
            <Field label="Autre date" htmlFor="tache-date" error={error('date')}>
              <input
                id="tache-date"
                className={`${inputClass} max-w-[220px]`}
                type="date"
                value={date}
                aria-invalid={!!error('date')}
                aria-describedby={error('date') && 'tache-date-erreur'}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          )}
          {noteOpen ? (
            <Field label="Note" optional htmlFor="tache-note">
              <textarea
                id="tache-note"
                rows={3}
                className={`${inputClass} resize-none`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
          ) : (
            <button type="button" className={`${linkButton} self-start`} onClick={() => setNoteOpen(true)}>
              <Icon name="plus" size={20} />
              Ajouter une note
            </button>
          )}
          {error('save') && <FieldError>{error('save')}</FieldError>}
          <div className="flex gap-3">
            <button disabled={busy} className={`${primaryButton} flex-1`}>
              {problem?.on === 'save' ? 'Réessayer' : 'Enregistrer'}
            </button>
            <button type="button" className={`${secondaryButton} flex-1`} onClick={cancel}>
              Annuler
            </button>
          </div>
          {task && (
            <div className="border-t border-control pt-3">
              <button type="button" disabled={busy} className={`${linkButton} !text-danger`} onClick={() => setConfirmation('remove')}>
                <Icon name="trash" size={20} />
                Supprimer la tâche
              </button>
            </div>
          )}
        </form>
      </Sheet>
      {confirmation === 'remove' && task && (
        <ConfirmDialog
          title="Supprimer cette tâche ?"
          message={`${task.name} et sa note seront effacées de cet appareil.`}
          confirmLabel="Supprimer"
          cancelLabel="Garder"
          destructive
          onConfirm={async () => {
            await deleteTask(task.id);
            close();
          }}
          onCancel={() => setConfirmation(null)}
        />
      )}
      {confirmation === 'discard' && (
        <ConfirmDialog
          title="Quitter sans enregistrer ?"
          message="Tes modifications ne seront pas enregistrées."
          confirmLabel="Quitter"
          cancelLabel="Rester"
          onConfirm={close}
          onCancel={() => setConfirmation(null)}
        />
      )}
    </>
  );
}

/** Ajout rapide, dans la liste : un nom, et c'est noté. */
function QuickTask({ date }: { date: string | null }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  useBeforeUnloadGuard(!!draft?.trim() || saving);
  const returnFocus = useRef(false);
  if (draft === null)
    return (
      <button
        ref={(element) => {
          if (element && returnFocus.current) {
            returnFocus.current = false;
            element.focus({ preventScroll: true });
          }
        }}
        className="tp"
        onClick={() => setDraft('')}
      >
        <Icon name="plus" size={24} />
        Ajouter une tâche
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
      className="grid gap-4 p-4"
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
      <Field label="Nom de la tâche" htmlFor="tache-rapide" error={failed ? 'L’appareil n’a pas pu enregistrer cette tâche. Ta saisie est conservée.' : undefined}>
        <input
          id="tache-rapide"
          className={inputClass}
          autoFocus
          required
          disabled={saving}
          value={draft}
          aria-describedby={failed ? 'tache-rapide-erreur' : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            setFailed(false);
          }}
        />
      </Field>
      <p className="flex items-center gap-2 text-base text-ink">
        <Icon name="calendar" size={20} />
        {date ? 'Prévue aujourd’hui' : 'Sans date'}
      </p>
      <div className="flex flex-wrap gap-2">
        <button className={`${primaryButton} disabled:!bg-frame`} disabled={saving || !draft.trim()}>
          {failed ? 'Réessayer' : 'Ajouter'}
        </button>
        <button type="button" className={secondaryButton} disabled={saving} onClick={reset}>
          Annuler
        </button>
      </div>
    </form>
  );
}

interface TaskActions {
  /** Tâche dont le changement est en cours d'enregistrement. */
  busy: string | undefined;
  /** Tâche dont le dernier changement a été refusé. */
  failed: string | undefined;
  onMark: (task: Task) => void;
  onEdit: (task: Task) => void;
}

function TaskLine({ task, dated = true, busy, failed, onMark, onEdit }: { task: Task; dated?: boolean } & TaskActions) {
  const today = useToday();
  const done = !!task.completedOn;
  const late = !done && !!task.date && task.date < dayKey(today);
  const when =
    dated && !done && task.date && task.date !== dayKey(today)
      ? late
        ? task.date === dayKey(subDays(today, 1)) ? 'Prévue hier' : `Prévue ${longDay(task.date, today)}`
        : capital(longDay(task.date, today))
      : null;
  return (
    <li className={`tl flex-wrap ${done ? 'fini' : ''}`}>
      <label className="case">
        <input type="checkbox" aria-label={task.name} checked={done} disabled={busy === task.id} onChange={() => onMark(task)} />
      </label>
      <button className="tv" onClick={() => onEdit(task)}>
        <span className="tn">{task.name}</span>
        {when && (
          <span className={`td ${late ? 'retard' : ''}`}>
            {late && <Icon name="clock" size={16} />}
            {when}
          </span>
        )}
        {busy === task.id && <span className="td animate-wait">Enregistrement…</span>}
      </button>
      {failed === task.id && (
        <div className="te relative z-10 w-full !pr-0">
          <FieldError>L’appareil n’a pas pu enregistrer ce changement. La tâche reste {done ? 'terminée' : 'à faire'}.</FieldError>
          <button className={`${secondaryButton} !min-h-11`} onClick={() => onMark(task)}>Réessayer</button>
        </div>
      )}
    </li>
  );
}

/** Terminées aujourd'hui : ouvertes jusqu'à trois, puis à la demande. */
function DoneTasks({ tasks, ...actions }: { tasks: Task[] } & TaskActions) {
  const [choice, setChoice] = useState<boolean>();
  if (!tasks.length) return null;
  const open = choice ?? tasks.length <= 3;
  return (
    <>
      <button className="tp gris" aria-expanded={open} onClick={() => setChoice(!open)}>
        <span>
          Terminées aujourd’hui <span className="font-normal text-muted">{tasks.length}</span>
        </span>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={20} />
      </button>
      {open && <ul>{tasks.map((t) => <TaskLine key={t.id} task={t} {...actions} />)}</ul>}
    </>
  );
}

export function LoadingLines({ children }: { children: ReactNode }) {
  return (
    <div className="ts p-4">
      <div aria-hidden="true" className="flex flex-col gap-5">
        {['55%', '42%', '63%'].map((width) => (
          <div key={width} className="flex items-center gap-4">
            <span className="size-6 rounded-[6px] bg-surface-2" />
            <span className="h-3.5 rounded-[6px] bg-surface-2" style={{ width }} />
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">{children}</p>
    </div>
  );
}

/** La liste du jour, sur l'accueil. */
export function TodayTasks({ groups, ...actions }: { groups: Groups } & TaskActions) {
  const today = dayKey(useToday());
  return (
    <div className="ts">
      {groups.pending.length > 0 ? (
        <ul>{groups.pending.map((t) => <TaskLine key={t.id} task={t} {...actions} />)}</ul>
      ) : (
        <p className="px-4 pb-1 pt-4 text-base font-semibold">
          {groups.done.length ? 'Toutes tes tâches du jour sont terminées' : 'Aucune tâche à faire aujourd’hui'}
        </p>
      )}
      <QuickTask date={today} />
      {groups.done.length > 0 && (
        <div className="border-t border-line">
          <DoneTasks tasks={groups.done} {...actions} />
        </div>
      )}
    </div>
  );
}

const heading = 'titre mb-2.5 mt-7 text-xl leading-tight text-ink';

/** Toutes les tâches, puis leur historique. */
export function TasksScreen({
  groups,
  history,
  onHistory,
  onBack,
  ...actions
}: {
  groups: Groups | undefined;
  history: boolean;
  onHistory: () => void;
  onBack: () => void;
} & TaskActions) {
  const today = useToday();
  const yesterday = dayKey(subDays(today, 1));
  if (history) {
    const days = [...new Set(groups?.past.map((t) => t.completedOn!))];
    return (
      <>
        <BackHeader title="Historique" parent="Toutes les tâches" onBack={onBack} />
        <div className={`${pageWidth} py-5 md:max-w-[760px]`}>
          <p className="mb-4 text-sm text-muted">Les tâches terminées les jours précédents.</p>
          <div className="ts">
            {days.map((day) => (
              <section key={day}>
                <h2 className="tj">{day === yesterday ? 'Hier' : capital(longDay(day, today))}</h2>
                <ul>
                  {groups!.past.filter((t) => t.completedOn === day).map((t) => (
                    <li key={t.id} className="tl">
                      <label className="case">
                        <input type="checkbox" aria-label={t.name} checked disabled={actions.busy === t.id} onChange={() => actions.onMark(t)} />
                      </label>
                      <button className="tv" onClick={() => actions.onEdit(t)}>
                        <span className="tn">{t.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </>
    );
  }
  const sections = groups
    ? ([
        ['À reprendre', groups.overdue],
        ['Aujourd’hui', groups.due],
        ['À venir', groups.later],
        ['Sans date', groups.undated],
      ] as const).filter(([, tasks]) => tasks.length > 0)
    : [];
  return (
    <>
      <BackHeader title="Toutes les tâches" parent="Aujourd’hui" onBack={onBack} />
      <div className={`${pageWidth} py-5 md:max-w-[760px]`}>
        {!groups ? (
          <LoadingLines>Chargement des tâches…</LoadingLines>
        ) : (
          <>
            {sections.length === 0 && (
              <div className="mb-6">
                <h2 className="titre text-xl leading-tight text-ink">Aucune tâche à faire</h2>
                <p className="mt-2 text-base text-ink">Ajoute ce que tu ne veux pas oublier, avec ou sans date.</p>
              </div>
            )}
            <div className="ts">
              <QuickTask date={null} />
            </div>
            {sections.map(([label, tasks]) => (
              <section key={label}>
                <h2 className={heading}>{label}</h2>
                <div className="ts">
                  <ul>{tasks.map((t) => <TaskLine key={t.id} task={t} {...actions} />)}</ul>
                </div>
              </section>
            ))}
            {groups.done.length > 0 && (
              <div className="ts mt-7">
                <DoneTasks tasks={groups.done} {...actions} />
              </div>
            )}
            {groups.past.length > 0 && (
              <button className={`${linkButton} mt-4`} onClick={onHistory}>
                <Icon name="clock" size={20} />
                Voir l’historique
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
