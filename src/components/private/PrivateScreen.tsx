import { useMemo, useState } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';
import type { HabitDraft } from '../../hooks/useHabits.ts';
import {
  usePrivateHabits,
  usePrivateArchivedHabits,
  createPrivateHabit,
  updatePrivateHabit,
  archivePrivateHabit,
  unarchivePrivateHabit,
  startPrivateTimer,
  pausePrivateTimer,
  resumePrivateTimer,
  cancelPrivateTimer,
} from '../../hooks/usePrivateHabits.ts';
import {
  usePrivateLogs,
  togglePrivateCheckin,
  addPrivateQuantityValue,
  setPrivateNote,
  stopPrivateTimer,
  togglePrivateChecklistItem,
} from '../../hooks/usePrivateHabitLogs.ts';
import { useVault } from '../../hooks/useVault.tsx';
import { useToday } from '../../hooks/useToday.ts';
import { useAsyncAction } from '../../hooks/useAsyncAction.ts';
import { exportPrivateBackup } from '../../hooks/usePrivateBackup.ts';
import { getCurrentStreak } from '../../lib/streaks.ts';
import { isDayComplete, formatProgress, progressPct, trackingOf, logsByDate } from '../../lib/tracking.ts';
import { describeFrequency, dayKey } from '../../lib/frequency.ts';
import { tint } from '../../lib/color.ts';
import { Icon } from '../ui/Icon.tsx';
import { Spinner } from '../ui/Spinner.tsx';
import { onActivateKey } from '../ui/a11y.ts';
import { HabitForm } from '../habits/HabitForm.tsx';
import { QuickEntrySheet } from '../habits/QuickEntrySheet.tsx';
import { PrivateJournalView } from './PrivateJournalView.tsx';

interface PrivateScreenProps {
  onBack: () => void;
}

type View = 'habits' | 'journal';

/**
 * Écran principal de la section privée : liste des habitudes (check-in en un
 * tap), création/édition via `HabitForm` réutilisé tel quel. Volontairement plus
 * simple que `HomeScreen` (pas de mini-grille, pas de mode Compact/Détaillé) —
 * la section privée n'a pas vocation à rivaliser visuellement, juste à exister
 * discrètement.
 */
export function PrivateScreen({ onBack }: PrivateScreenProps) {
  const { lock, key } = useVault();
  const [view, setView] = useState<View>('habits');
  const [editing, setEditing] = useState<Habit | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [sheetHabit, setSheetHabit] = useState<Habit | null>(null);

  const habits = usePrivateHabits();
  const archived = usePrivateArchivedHabits();
  const logs = usePrivateLogs();
  const today = useToday();
  const todayKey = dayKey(today);
  const exportAction = useAsyncAction();

  const logsByHabit = useMemo(() => {
    const m = new Map<string, HabitLog[]>();
    for (const l of logs ?? []) {
      const arr = m.get(l.habitId);
      if (arr) arr.push(l);
      else m.set(l.habitId, [l]);
    }
    return m;
  }, [logs]);

  async function handleSubmit(draft: HabitDraft) {
    if (!key) return;
    if (editing) await updatePrivateHabit(key, editing.id, draft);
    else await createPrivateHabit(key, draft);
    setShowForm(false);
    setEditing(null);
  }

  async function handleArchive() {
    if (!editing) return;
    await archivePrivateHabit(editing.id);
    setShowForm(false);
    setEditing(null);
  }

  if (showForm) {
    return (
      <HabitForm
        {...(editing ? { habit: editing, onArchive: handleArchive } : {})}
        onSubmit={handleSubmit}
        onCancel={() => {
          setShowForm(false);
          setEditing(null);
        }}
      />
    );
  }

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line-soft bg-frame/85 px-3.5 py-4 backdrop-blur-xl">
        <button
          onClick={onBack}
          aria-label="Retour"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="chevronLeft" size={22} stroke={1.8} />
        </button>
        <div className="text-[15px] font-medium text-ink">Notes</div>
        <button
          onClick={lock}
          aria-label="Verrouiller"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="lock" size={18} stroke={1.8} />
        </button>
      </header>

      <div className="px-5 pt-4">
        <div className="inline-flex rounded-full border border-line bg-surface p-[3px]">
          <SegToggle label="Habitudes" active={view === 'habits'} onClick={() => setView('habits')} />
          <SegToggle label="Journal" active={view === 'journal'} onClick={() => setView('journal')} />
        </div>
      </div>

      {view === 'habits' ? (
        <div className="flex flex-col gap-3 px-5 pb-8 pt-4">
          {habits === undefined ? (
            <p className="py-10 text-center text-sm text-faint">Chargement…</p>
          ) : habits.length === 0 ? (
            <div className="rounded-[18px] border border-dashed border-line py-12 text-center text-sm text-faint">
              Aucune habitude ici pour l'instant.
            </div>
          ) : (
            habits.map((habit) => {
              const hl = logsByHabit.get(habit.id) ?? [];
              const byDate = logsByDate(hl);
              const todayLog = byDate.get(todayKey);
              // CHECKLIST comme QUANTITY : le tap ouvre la saisie. Sans ce cas,
              // une habitude à étapes serait basculée comme un booléen — jour
              // validé d'un coup, étapes jamais cochées.
              const opensSheet = trackingOf(habit).type !== 'BOOLEAN';
              return (
                <PrivateHabitRow
                  key={habit.id}
                  habit={habit}
                  done={isDayComplete(habit, todayLog)}
                  streak={getCurrentStreak(habit, hl, today)}
                  todayLog={todayLog}
                  onToggle={() => {
                    if (!key) return;
                    if (opensSheet) setSheetHabit(habit);
                    else void togglePrivateCheckin(key, habit.id, today);
                  }}
                  onOpenNote={() => setSheetHabit(habit)}
                  onEdit={() => {
                    setEditing(habit);
                    setShowForm(true);
                  }}
                />
              );
            })
          )}

          <button
            onClick={() => {
              setEditing(null);
              setShowForm(true);
            }}
            className="mt-1 flex items-center justify-center gap-2 rounded-xl border border-dashed border-line py-3 text-sm font-medium text-muted hover:text-ink"
          >
            <Icon name="plus" size={16} />
            Nouvelle habitude
          </button>

          {archived && archived.length > 0 && <ArchivedList habits={archived} />}
        </div>
      ) : (
        <PrivateJournalView habits={habits ?? []} />
      )}

      <div className="px-5 pb-8">
        <div className="rounded-[18px] border border-line bg-surface p-4">
          <div className="text-sm font-semibold text-ink">Exporter cette section</div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-faint">
            Fichier séparé de tes exports habituels, toujours chiffré avec ce mot
            de passe.
          </p>
          <button
            onClick={() => exportAction.run(exportPrivateBackup)}
            disabled={exportAction.busy}
            aria-busy={exportAction.busy}
            className="mt-3.5 inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-ink disabled:opacity-60"
          >
            {exportAction.busy && <Spinner size={14} />}
            {exportAction.busy ? 'Export en cours…' : 'Exporter'}
          </button>
          {exportAction.error && (
            <p className="mt-3 text-[13px] text-[#E0709A]">{exportAction.error}</p>
          )}
        </div>
      </div>

      {sheetHabit && key && (
        <QuickEntrySheet
          habit={sheetHabit}
          todayLog={logsByHabit.get(sheetHabit.id)?.find((l) => l.date === todayKey)}
          actions={{
            addQuantityValue: (amount, note) => addPrivateQuantityValue(key, sheetHabit.id, today, amount, note),
            setNote: (note) => setPrivateNote(key, sheetHabit.id, today, note),
            startTimer: () => startPrivateTimer(sheetHabit.id),
            pauseTimer: () => pausePrivateTimer(sheetHabit.id),
            resumeTimer: () => resumePrivateTimer(sheetHabit.id),
            stopTimer: (note) =>
              stopPrivateTimer(
                key,
                sheetHabit.id,
                sheetHabit.tracking?.type === 'QUANTITY' ? sheetHabit.tracking.unit : 'min',
                note,
              ),
            cancelTimer: () => cancelPrivateTimer(sheetHabit.id),
            // `sheetHabit` est l'habitude DÉCHIFFRÉE : c'est donc ici, et pas
            // dans le hook, qu'on sait combien d'étapes compte la checklist.
            toggleChecklistItem: (itemId) =>
              togglePrivateChecklistItem(
                key,
                sheetHabit.id,
                today,
                itemId,
                sheetHabit.tracking?.type === 'CHECKLIST' ? sheetHabit.tracking.items.length : 0,
              ),
          }}
          onClose={() => setSheetHabit(null)}
        />
      )}
    </div>
  );
}

function PrivateHabitRow({
  habit,
  done,
  streak,
  todayLog,
  onToggle,
  onOpenNote,
  onEdit,
}: {
  habit: Habit;
  done: boolean;
  streak: number;
  todayLog: HabitLog | undefined;
  onToggle: () => void;
  onOpenNote: () => void;
  onEdit: () => void;
}) {
  const tracking = trackingOf(habit);
  // QUANTITY et CHECKLIST : anneau qui se remplit et progression chiffrée.
  const isQuantity = tracking.type !== 'BOOLEAN';
  const pct = progressPct(tracking, todayLog?.value);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onEdit}
      onKeyDown={onActivateKey(onEdit)}
      className="flex cursor-pointer items-center gap-3.5 rounded-[18px] border border-line bg-surface px-[15px] py-[13px]"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
        style={{ background: tint(habit.color), color: habit.color }}
      >
        <Icon name={habit.icon} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium text-ink">{habit.name}</div>
        <div className="mt-1.5 flex items-center gap-2">
          {streak > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 py-[3px] pl-1.5 pr-2.5 text-accent">
              <Icon name="flame" size={12} stroke={1.9} />
              <span className="font-mono text-xs font-medium">{streak} j</span>
            </span>
          ) : (
            <span className="text-xs text-faint">Aucune série</span>
          )}
          <span className="text-xs text-faint">·</span>
          {isQuantity && todayLog?.value ? (
            <span className="font-mono text-xs text-muted">{formatProgress(habit, todayLog.value)}</span>
          ) : (
            <span className="text-xs text-faint">{describeFrequency(habit.frequency)}</span>
          )}
        </div>
      </div>
      {!isQuantity && done && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpenNote();
          }}
          aria-label="Ajouter une note"
          className="shrink-0 text-faint hover:text-muted"
        >
          <Icon name="pen" size={14} stroke={1.7} />
        </button>
      )}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        aria-pressed={done}
        aria-label={done ? 'Modifier la saisie' : isQuantity ? 'Ajouter une valeur' : 'Valider'}
        className="shrink-0"
      >
        {done ? (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-frame [animation:pop_.28s_ease]">
            <Icon name="check" size={16} stroke={2.5} />
          </span>
        ) : isQuantity ? (
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full"
            style={{ background: `conic-gradient(var(--color-accent) ${pct}%, var(--color-ring-empty) 0)` }}
          >
            <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-surface text-muted">
              <Icon name="plus" size={16} stroke={2} />
            </span>
          </span>
        ) : (
          <span className="block h-8 w-8 rounded-full border-2 border-ring-empty" />
        )}
      </button>
    </div>
  );
}

function SegToggle({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
        active ? 'bg-ink text-frame' : 'text-muted'
      }`}
    >
      {label}
    </button>
  );
}

function ArchivedList({ habits }: { habits: Habit[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2 flex flex-col gap-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 self-start text-xs font-medium text-faint hover:text-muted"
      >
        <Icon name="archive" size={14} />
        Archivées ({habits.length}) {open ? '▾' : '▸'}
      </button>
      {open &&
        habits.map((habit) => (
          <div
            key={habit.id}
            className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface/60 px-[15px] py-[11px] opacity-70"
          >
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ background: tint(habit.color), color: habit.color }}
            >
              <Icon name={habit.icon} size={18} />
            </span>
            <div className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{habit.name}</div>
            <button
              onClick={() => void unarchivePrivateHabit(habit.id)}
              className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
            >
              Restaurer
            </button>
          </div>
        ))}
    </div>
  );
}
