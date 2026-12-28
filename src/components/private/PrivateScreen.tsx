import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import type { HabitDraft } from '../../hooks/useHabits.ts';
import {
  usePrivateHabits,
  usePrivateArchivedHabits,
  createPrivateHabit,
  updatePrivateHabit,
  archivePrivateHabit,
  deletePrivateHabit,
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
  setPrivateQuantityValue,
  stopPrivateTimer,
  togglePrivateChecklistItem,
} from '../../hooks/usePrivateHabitLogs.ts';
import { useVault } from '../../hooks/useVault.tsx';
import { confirmSaved, showNotice } from '../../hooks/useNotice.ts';
import { useToday } from '../../hooks/useToday.ts';
import { useBackLayer } from '../../hooks/useBackButton.ts';
import { leave } from '../../hooks/useUnsavedGuard.ts';
import { useAsyncAction } from '../../hooks/useAsyncAction.ts';
import { exportPrivateBackup, getLastPrivateBackupAt } from '../../hooks/usePrivateBackup.ts';
import { describePeriod, getCurrentStreak, isOver } from '../../lib/streaks.ts';
import { isDayComplete, trackingOf, logsByDate } from '../../lib/tracking.ts';
import { dayKey, describeEnd } from '../../lib/frequency.ts';
import { capitalize } from '../../lib/habitPhrase.ts';
import { Icon } from '../ui/Icon.tsx';
import {
  BackHeader,
  EmptyState,
  HabitTile,
  IconButton,
  Segmented,
  pageWidth,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';
import { Spinner } from '../ui/Spinner.tsx';
import { Waiting } from '../ui/Waiting.tsx';
import { HabitForm } from '../habits/HabitForm.tsx';
import { PaintedRow } from '../habits/HabitRow.tsx';
import { QuickEntrySheet } from '../habits/QuickEntrySheet.tsx';
import { PrivateJournalView } from './PrivateJournalView.tsx';

interface PrivateScreenProps {
  parent?: string;
  onBack: () => void;
}

type View = 'habits' | 'journal';
const VIEWS: { value: View; label: string }[] = [
  { value: 'habits', label: 'Habitudes' },
  { value: 'journal', label: 'Journal' },
];

/**
 * Écran principal de la section privée : liste des habitudes (check-in en un
 * tap), création/édition via `HabitForm` réutilisé tel quel. Volontairement plus
 * simple que `HomeScreen` (pas de mini-grille, pas de mode Compact/Détaillé) —
 * la section privée n'a pas vocation à rivaliser visuellement, juste à exister
 * discrètement.
 */
export function PrivateScreen({ onBack, parent = 'Menu personnel' }: PrivateScreenProps) {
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
  // Relue à chaque rendu, donc aussi quand l'export se termine.
  const lastExport = getLastPrivateBackupAt();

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
    // Sans le nom : ce message peut rester affiché une fois sorti d'ici.
    confirmSaved(editing ? 'Modifications enregistrées.' : 'Habitude ajoutée.');
    setShowForm(false);
    setEditing(null);
  }

  async function handleArchive() {
    if (!editing || !key) return;
    const { id } = editing;
    try { await archivePrivateHabit(key, id); }
    catch (error) { showNotice({ message: error instanceof Error ? error.message : 'Archivage impossible.' }); return; }
    showNotice({
      message: 'Habitude archivée. Son historique est gardé.',
      seconds: 10,
    });
    setShowForm(false);
    setEditing(null);
  }

  function closeForm() {
    setShowForm(false);
    setEditing(null);
  }
  const closeFormSafely = () => leave(closeForm);
  // Le formulaire occupe l'écran sans en être un pour `App` : sans ce niveau, le retour
  // du téléphone quitterait l'espace privé.
  useBackLayer(closeFormSafely, showForm);

  if (showForm) {
    return (
      <HabitForm
        privateSpace
        {...(editing ? { habit: editing, onArchive: handleArchive, onDelete: async () => { if (key) {await deletePrivateHabit(key,editing.id);closeForm();} } } : {})}
        reminderNotice="Il dira seulement « Rappel », sans le nom. Son heure et son rythme ne sont pas chiffrés."
        endNotice="Après ce jour, le rappel s’arrête quand tu rouvres cette section."
        onSubmit={handleSubmit}
        onCancel={closeFormSafely}
      />
    );
  }

  return (
    <div>
      <BackHeader title="Espace privé" parent={parent} onBack={onBack}>
        <IconButton icon="lock" label="Verrouiller" labelled className="text-muted hover:text-ink md:bg-surface-2 md:text-ink" onClick={() => leave(lock)} />
      </BackHeader>

      <div className={`${pageWidth} pt-2 md:pt-6`}>
        <Segmented className="max-w-[420px]" options={VIEWS} value={view} onChange={(v) => leave(() => setView(v))} />
      </div>

      {view === 'habits' ? (
        <div className={`${pageWidth} flex flex-col gap-2 pb-8 pt-4`}>
          {habits === undefined ? (
            <Waiting />
          ) : habits.length === 0 ? (
            <EmptyState>Aucune habitude ici pour l'instant.</EmptyState>
          ) : (
            <div className="grid auto-rows-fr gap-2 lg:grid-cols-2 2xl:grid-cols-3">
            {habits.map((habit) => {
              const hl = logsByHabit.get(habit.id) ?? [];
              const byDate = logsByDate(hl);
              const todayLog = byDate.get(todayKey);
              // CHECKLIST comme QUANTITY : le tap ouvre la saisie. Sans ce cas,
              // une habitude à étapes serait basculée comme un booléen — jour
              // validé d'un coup, étapes jamais cochées.
              const opensSheet = trackingOf(habit).type !== 'BOOLEAN';
              return (
                <PaintedRow
                  key={habit.id}
                  habit={habit}
                  done={isDayComplete(habit, todayLog)}
                  streak={getCurrentStreak(habit, hl, today)}
                  weekLabel={
                    isOver(today, habit)
                      ? capitalize(describeEnd(habit.endDate!, todayKey))
                      : describePeriod(habit, byDate, today, today)
                  }
                  log={todayLog}
                  onToggle={() => {
                    if (!key) return;
                    if (opensSheet) setSheetHabit(habit);
                    else void togglePrivateCheckin(key, habit.id, today);
                  }}
                  keepNote
                  onOpenNote={() => setSheetHabit(habit)}
                  onOpen={() => {
                    setEditing(habit);
                    setShowForm(true);
                  }}
                />
              );
            })}
            </div>
          )}

          <button
            onClick={() => {
              setEditing(null);
              setShowForm(true);
            }}
            className={`${primaryButton} mt-2 md:self-start`}
          >
            <Icon name="plus" size={20} stroke={2.4} />
            Nouvelle habitude
          </button>

          {archived && archived.length > 0 && <ArchivedList habits={archived} />}
        </div>
      ) : (
        <PrivateJournalView habits={habits ?? []} />
      )}

      <div className={`${pageWidth} pb-8`}>
        <div className="rounded-card bg-surface p-4">
          <h2 className="text-lg font-extrabold tracking-tight text-ink">Exporter cette section</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Fichier séparé de tes exports habituels, toujours chiffré avec ce mot
            de passe.
          </p>
          <button
            onClick={() => exportAction.run(exportPrivateBackup)}
            disabled={exportAction.busy}
            aria-busy={exportAction.busy}
            className={`${secondaryButton} mt-4`}
          >
            {exportAction.busy && <Spinner size={14} />}
            {exportAction.busy ? 'Export en cours…' : 'Exporter'}
          </button>
          {exportAction.error && (
            <p className="mt-3 text-sm text-danger">{exportAction.error}</p>
          )}
          <p className="mt-3 text-sm text-muted">
            {lastExport
              ? `Dernier export : ${format(parseISO(lastExport), 'do MMMM yyyy', { locale: fr })}`
              : 'Aucun export pour l’instant. C’est la seule copie possible de cette section.'}
          </p>
        </div>
      </div>

      {sheetHabit && key && (
        <QuickEntrySheet
          habit={sheetHabit}
          todayLog={logsByHabit.get(sheetHabit.id)?.find((l) => l.date === todayKey)}
          actions={{
            addQuantityValue: (amount, note) => addPrivateQuantityValue(key, sheetHabit.id, today, amount, note),
            setQuantityValue: (value, note) =>
              setPrivateQuantityValue(key, sheetHabit.id, today, value, note),
            setNote: (note) => setPrivateNote(key, sheetHabit.id, today, note),
            startTimer: () => startPrivateTimer(sheetHabit.id),
            pauseTimer: () => pausePrivateTimer(key, sheetHabit.id),
            resumeTimer: () => resumePrivateTimer(sheetHabit.id),
            stopTimer: (note) => stopPrivateTimer(key, sheetHabit.id, note),
            cancelTimer: () => cancelPrivateTimer(key, sheetHabit.id),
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

function ArchivedList({ habits }: { habits: Habit[] }) {
  const { key } = useVault();
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-2 flex flex-col gap-2">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-muted hover:text-ink"
      >
        <Icon name="archive" size={16} />
        Archivées ({habits.length})
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} stroke={2} />
      </button>
      {open &&
        habits.map((habit) => (
          <div
            key={habit.id}
            className="flex items-center gap-3 rounded-card bg-surface px-3.5 py-2.5"
          >
            <HabitTile habit={habit} size={36} />
            <div className="min-w-0 flex-1 text-base font-semibold text-ink">{habit.name}</div>
            <button
              onClick={() => { if (key) void unarchivePrivateHabit(key, habit.id); }}
              className="min-h-10 rounded-chip bg-surface-2 px-3.5 text-sm font-semibold text-ink"
            >
              Restaurer
            </button>
          </div>
        ))}
    </div>
  );
}
