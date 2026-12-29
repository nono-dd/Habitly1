import { useMemo, useState, type ReactNode } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog } from '../../db/types.ts';
import { groupLogDates } from '../../hooks/useHabitLogs.ts';
import type { HabitDraft } from '../../hooks/useHabits.ts';
import * as store from '../../hooks/usePrivateHabits.ts';
import * as journal from '../../hooks/usePrivateHabitLogs.ts';
import { exportPrivateBackup, getLastPrivateBackupAt } from '../../hooks/usePrivateBackup.ts';
import { useVault } from '../../hooks/useVault.tsx';
import { SessionConflict } from '../../hooks/timerLock.ts';
import { confirmSaved, showNotice } from '../../hooks/useNotice.ts';
import { useToday } from '../../hooks/useToday.ts';
import { useTopOnChange } from '../../hooks/useTopOnChange.ts';
import { useBackLayer } from '../../hooks/useBackButton.ts';
import { leave } from '../../hooks/useUnsavedGuard.ts';
import { useAsyncAction } from '../../hooks/useAsyncAction.ts';
import { dayStates } from '../../lib/dayState.ts';
import { dayKey, describeFrequency, formatDayHeader, quotaOf } from '../../lib/frequency.ts';
import { describePause, pauseOn } from '../../lib/pauses.ts';
import { quotaFor } from '../../lib/regularity.ts';
import { SessionDatesUnavailable } from '../../lib/session.ts';
import { armTimerSound } from '../../lib/sound.ts';
import { frequencyOn, isOpenDay, scanStreaks } from '../../lib/streaks.ts';
import { isDayComplete } from '../../lib/tracking.ts';
import { trackingOn } from '../../lib/versions.ts';
import { HabitCalendar } from '../calendar/HabitCalendar.tsx';
import { StreakCard } from '../detail/StreakCard.tsx';
import { habitFacts } from '../detail/habitFacts.ts';
import { DeleteHabitDialog } from '../habits/DeleteHabitDialog.tsx';
import { FocusSession, type TimerActions } from '../habits/FocusTimer.tsx';
import { HabitForm } from '../habits/HabitForm.tsx';
import { AsideLine, HabitLine } from '../habits/HabitLine.tsx';
import { PauseSheet } from '../habits/PauseSheet.tsx';
import { QuickEntrySheet } from '../habits/QuickEntrySheet.tsx';
import { HabitCard, quickStep, type HabitFailure, type HabitRow } from '../today/HabitCard.tsx';
import { Icon } from '../ui/Icon.tsx';
import { MenuItem } from '../ui/MenuItem.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import {
  BackHeader,
  EmptyState,
  Facts,
  createButton,
  linkButton,
  pageWidth,
  press,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';
import { Spinner } from '../ui/Spinner.tsx';
import { Waiting } from '../ui/Waiting.tsx';
import { PrivateJournalView } from './PrivateJournalView.tsx';

type View =
  | { at: 'home' | 'manage' | 'journal' }
  | { at: 'detail' | 'calendar'; id: string }
  | { at: 'form'; id?: string };

const HOME: View = { at: 'home' };
const NO_LOGS: ReadonlyMap<string, HabitLog> = new Map();

const roundButton = `flex size-12 shrink-0 items-center justify-center rounded-full ${press}`;

/**
 * L'espace privé ouvert : les habitudes du jour, leur gestion, leur calendrier et le
 * journal. Tout se passe ici, sous des en-têtes nuit ; rien n'en sort.
 */
export function PrivateScreen({ onBack }: { onBack: () => void }) {
  const { lock, key } = useVault();
  /** Vues ouvertes l'une depuis l'autre ; le retour en ferme une. */
  const [path, setPath] = useState<View[]>([HOME]);
  const view = path.at(-1)!;
  const open = (next: View) => leave(() => setPath((p) => [...p, next]));
  const close = () => setPath((p) => (p.length > 1 ? p.slice(0, -1) : p));
  const closeSafely = () => leave(close);
  useBackLayer(closeSafely, path.length > 1);
  useBackLayer(closeSafely, path.length > 2);
  useBackLayer(closeSafely, path.length > 3);
  useBackLayer(closeSafely, path.length > 4);
  useTopOnChange(view);

  const habits = store.usePrivateHabits();
  const archived = store.usePrivateArchivedHabits();
  const logs = journal.usePrivateLogs();
  const today = useToday();
  const todayKey = dayKey(today);
  const byDate = useMemo(() => groupLogDates(logs ?? []), [logs]);
  const entriesOf = (id: string) => byDate.get(id) ?? NO_LOGS;

  /** Saisie ouverte : une habitude, un jour. */
  const [sheet, setSheet] = useState<{ id: string; date: Date }>();
  /** Séance au premier plan. */
  const [focused, setFocused] = useState<string>();
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState<'pause' | 'delete'>();
  const [busy, setBusy] = useState<string>();
  const [failure, setFailure] = useState<{ id: string } & HabitFailure>();

  const parentOf = (): string => {
    const before = path.at(-2);
    if (!before || before.at === 'home') return 'Espace privé';
    if (before.at === 'manage') return 'Habitudes privées';
    return 'id' in before ? (habits?.find((h) => h.id === before.id)?.name ?? 'Retour') : 'Retour';
  };
  const lockButton = (
    <button type="button" aria-label="Verrouiller" onClick={() => leave(lock)} className={`${roundButton} border border-current`}>
      <Icon name="lock" size={22} />
    </button>
  );
  const page = (title: string, children: ReactNode, options?: ReactNode) => (
    <div>
      <BackHeader title={title} parent={parentOf()} onBack={closeSafely} look="nuit">
        {lockButton}
        {options}
      </BackHeader>
      {children}
    </div>
  );

  const current = 'id' in view && view.id ? (habits?.find((h) => h.id === view.id) ?? archived?.find((h) => h.id === view.id)) : undefined;

  async function handleSubmit(draft: HabitDraft) {
    if (!key) return;
    if (current) await store.updatePrivateHabit(key, current.id, draft);
    else await store.createPrivateHabit(key, draft);
    // Sans le nom : ce message peut rester affiché une fois sorti d'ici.
    confirmSaved(current ? 'Modifications enregistrées.' : 'Habitude ajoutée.');
    close();
  }

  async function handleArchive(habit: Habit) {
    if (!key) return;
    try {
      await store.archivePrivateHabit(key, habit.id);
    } catch (error) {
      showNotice({ message: error instanceof Error ? error.message : 'Archivage impossible.' });
      return;
    }
    showNotice({ message: 'Habitude archivée. Son historique est gardé.', seconds: 10 });
    close();
  }

  /** Un geste à la fois ; un refus se dit sur la carte. */
  async function run(id: string, action: () => Promise<unknown>, refused: string) {
    if (busy) return;
    setBusy(id);
    setFailure(undefined);
    try {
      await action();
    } catch (error) {
      setFailure({
        id,
        text: error instanceof SessionDatesUnavailable || error instanceof SessionConflict ? error.message : refused,
        onClose: () => setFailure(undefined),
      });
    } finally {
      setBusy(undefined);
    }
  }
  const NOT_SAVED = 'L’appareil n’a pas pu enregistrer ce changement. Rien n’a changé.';

  function act({ h }: HabitRow) {
    if (!key) return;
    const plus = quickStep(h);
    if (h.tracking.type === 'BOOLEAN') void run(h.id, () => journal.togglePrivateCheckin(key, h.id, today), NOT_SAVED);
    else if (plus) void run(h.id, () => journal.addPrivateQuantityValue(key, h.id, today, plus), NOT_SAVED);
    else if (h.tracking.type === 'QUANTITY') {
      armTimerSound();
      void run(h.id, async () => { await store.startPrivateTimer(h.id); setFocused(h.id); }, 'L’appareil n’a pas pu démarrer la session.');
    } else setSheet({ id: h.id, date: today });
  }

  const sessionOf = (id: string): TimerActions => ({
    pause: () => { if (key) void run(id, () => store.pausePrivateTimer(key, id), 'L’appareil n’a pas pu mettre la session en pause.'); },
    resume: () => { armTimerSound(); void run(id, () => store.resumePrivateTimer(id), 'L’appareil n’a pas pu reprendre la session.'); },
    stop: () => { if (key) void run(id, () => journal.stopPrivateTimer(key, id), 'L’appareil n’a pas pu enregistrer la session. Elle reste ouverte.'); },
    cancel: () => { if (key) void run(id, () => store.cancelPrivateTimer(key, id), 'L’appareil n’a pas pu annuler la session. Elle reste ouverte.'); },
  });

  const stateFor = (habit: Habit) => {
    const entries = entriesOf(habit.id);
    const scan = scanStreaks(habit, [...entries.values()], today);
    return { entries, streak: scan.current, stateOf: dayStates(habit, entries, today, scan.frozenDays) };
  };

  function daySheet() {
    const raw = sheet && habits?.find((h) => h.id === sheet.id);
    if (!sheet || !raw || !key) return null;
    const { id, date } = sheet;
    const habit = { ...raw, tracking: trackingOn(raw, dayKey(date)) };
    return (
      <QuickEntrySheet
        habit={habit}
        todayLog={entriesOf(id).get(dayKey(date))}
        forDate={date}
        actions={{
          setQuantityValue: (value, note) => journal.setPrivateQuantityValue(key, id, date, value, note),
          setNote: (note) => journal.setPrivateNote(key, id, date, note),
          startTimer: () => store.startPrivateTimer(id),
          pauseTimer: () => store.pausePrivateTimer(key, id),
          resumeTimer: () => store.resumePrivateTimer(id),
          stopTimer: (note) => journal.stopPrivateTimer(key, id, note),
          cancelTimer: () => store.cancelPrivateTimer(key, id),
          // L'habitude est DÉCHIFFRÉE ici, pas dans le hook : ici seulement on sait
          // combien d'étapes compte la liste.
          toggleChecklistItem: (itemId) =>
            journal.togglePrivateChecklistItem(key, id, date, itemId, habit.tracking.type === 'CHECKLIST' ? habit.tracking.items.length : 0),
        }}
        onClose={() => setSheet(undefined)}
        onOpenHabit={
          view.at === 'home'
            ? () => {
                setSheet(undefined);
                open({ at: 'detail', id });
              }
            : undefined
        }
      />
    );
  }

  if (view.at === 'form') {
    if (view.id && !current) return <Waiting className="py-16" />;
    return (
      <HabitForm
        key={view.id ?? 'nouvelle'}
        privateSpace
        parent={parentOf()}
        {...(current ? { habit: current } : {})}
        reminderNotice="Il dira seulement « Rappel », sans le nom. Son heure et son rythme ne sont pas chiffrés."
        endNotice="Après ce jour, le rappel s’arrête quand tu rouvres cette section."
        onSubmit={handleSubmit}
        onCancel={closeSafely}
      />
    );
  }

  if (view.at === 'journal') return page('Journal', <PrivateJournalView habits={habits ?? []} />);

  if (view.at === 'manage') {
    const active = (habits ?? []).filter((h) => !pauseOn(h, todayKey));
    const paused = (habits ?? []).filter((h) => pauseOn(h, todayKey));
    return page(
      'Habitudes privées',
      <div className={`${pageWidth} flex max-w-[720px] flex-col gap-6 pb-8 pt-5 md:pt-6`}>
        {!habits && <Waiting />}
        {active.length > 0 && (
          <Group title="Actives">
            {active.map((h) => <HabitLine key={h.id} habit={h} onOpen={() => open({ at: 'detail', id: h.id })} />)}
          </Group>
        )}
        {paused.length > 0 && (
          <Group title="En pause">
            {paused.map((h) => (
              <AsideLine
                key={h.id}
                habit={h}
                note={describePause(pauseOn(h, todayKey)!, todayKey, todayKey)}
                action="Reprendre"
                onAction={() => { if (key) void store.resumePrivateHabit(key, h.id); }}
                onOpen={() => open({ at: 'detail', id: h.id })}
              />
            ))}
          </Group>
        )}
        {!!archived?.length && (
          <Group title="Archivées">
            {archived.map((h) => (
              <AsideLine
                key={h.id}
                habit={h}
                note={describeFrequency(h.frequency)}
                action="Restaurer"
                onAction={() => { if (key) void store.unarchivePrivateHabit(key, h.id); }}
              />
            ))}
          </Group>
        )}
        <button type="button" onClick={() => open({ at: 'form' })} className={`${createButton} self-start`}>
          <Icon name="plus" size={20} stroke={2.4} />
          Créer une habitude privée
        </button>
      </div>,
    );
  }

  if (view.at === 'detail' || view.at === 'calendar') {
    if (!current) return page('', <Waiting className="py-16" />);
    if (view.at === 'calendar') {
      const { entries, streak, stateOf } = stateFor(current);
      return (
        <>
          {page(
            current.name,
            <div className={`${pageWidth} flex max-w-[720px] flex-col gap-6 pb-8 pt-5 md:pt-6`}>
              <HabitCalendar
                habit={current}
                byDate={entries}
                today={today}
                stateOf={stateOf}
                streak={streak}
                canSkip={false}
                actionsOn={(date, state) => ({
                  setValue: (value) => (key ? journal.setPrivateQuantityValue(key, current.id, date, value) : Promise.resolve()),
                  choose: async (choice) => {
                    if (key && (choice === 'done') !== (state === 'done')) await journal.togglePrivateCheckin(key, current.id, date);
                  },
                  openSheet: () => setSheet({ id: current.id, date }),
                })}
              />
              <StreakCard habit={current} logs={[...entries.values()]} today={today} />
            </div>,
          )}
          {daySheet()}
        </>
      );
    }
    const pause = pauseOn(current, todayKey);
    const resume = () => { if (key) void store.resumePrivateHabit(key, current.id); };
    return (
      <>
        {page(
          '',
          <div className={`${pageWidth} flex max-w-[720px] flex-col gap-6 pb-8 pt-5 md:pt-6`}>
            <h1 className="titre break-words text-[26px] leading-tight text-ink max-[359px]:text-[23px]">{current.name}</h1>
            <Facts items={habitFacts(current, entriesOf(current.id), today)} />
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => open({ at: 'form', id: current.id })} className={primaryButton}>
                <Icon name="pen" size={20} />
                Modifier
              </button>
              <button type="button" onClick={() => open({ at: 'calendar', id: current.id })} className={secondaryButton}>
                <Icon name="calendar" size={20} />
                Voir le calendrier
              </button>
              {pause && <button type="button" onClick={resume} className={secondaryButton}>Reprendre</button>}
            </div>
          </div>,
          <button type="button" aria-label="Options de l’habitude" onClick={() => setMenu(true)} className={`${roundButton} bg-white text-brand-blue`}>
            <Icon name="dots" size={22} stroke={2.6} />
          </button>,
        )}
        {menu && (
          <Sheet labelledBy="privee-options" onClose={() => setMenu(false)} look="menu">
            <h2 id="privee-options" className="sr-only">Options de l’habitude</h2>
            <MenuItem
              icon={pause ? 'play' : 'pause'}
              label={pause ? 'Reprendre' : 'Mettre en pause'}
              onClick={() => {
                setMenu(false);
                if (pause) resume();
                else setAsking('pause');
              }}
            />
            <MenuItem icon="archive" label="Archiver" onClick={() => { setMenu(false); void handleArchive(current); }} />
            <div aria-hidden="true" className="mx-3 my-1 border-t border-line" />
            <MenuItem icon="trash" label="Supprimer" danger onClick={() => { setMenu(false); setAsking('delete'); }} />
          </Sheet>
        )}
        {asking === 'pause' && (
          <PauseSheet
            habit={current}
            today={today}
            onPick={(days) => {
              setAsking(undefined);
              if (key) void store.pausePrivateHabit(key, current.id, days);
            }}
            onClose={() => setAsking(undefined)}
          />
        )}
        {asking === 'delete' && (
          <DeleteHabitDialog
            habit={current}
            privateSpace
            onConfirm={async () => {
              if (key) await store.deletePrivateHabit(key, current.id);
              setAsking(undefined);
              close();
            }}
            onCancel={() => setAsking(undefined)}
          />
        )}
      </>
    );
  }

  const rows = (habits ?? [])
    .filter((h) => isOpenDay(today, h))
    .map<HabitRow>((raw) => {
      const h = { ...raw, tracking: trackingOn(raw, todayKey) };
      const entries = entriesOf(h.id);
      const log = entries.get(todayKey);
      return { h, log, done: isDayComplete(h, log), q: quotaOf(frequencyOn(today, h)) ? quotaFor(h, entries, today, today) : null };
    });
  const none = habits?.length === 0;

  return (
    <div>
      <BackHeader
        title="Espace privé"
        subtitle={<span className="inline-block first-letter:uppercase">{formatDayHeader(today)}</span>}
        parent="Verrouiller et quitter"
        backIcon="lock"
        onBack={() => leave(() => { lock(); onBack(); })}
        look="nuit"
      />
      <div className={`${pageWidth} flex max-w-[720px] flex-col gap-6 pb-8 pt-6`}>
        {!habits || !logs ? (
          <Waiting />
        ) : (
          <section>
            {none ? (
              <>
                <h2 className="titre text-xl text-ink">Ton espace est prêt</h2>
                <p className="mt-2 text-base text-ink">Tes habitudes privées seront ici, et seulement ici.</p>
              </>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between gap-4">
                  <h2 className="titre text-xl text-ink">Mes habitudes</h2>
                  <button type="button" className={linkButton} onClick={() => open({ at: 'manage' })}>Gérer</button>
                </div>
                {rows.length === 0 ? (
                  <EmptyState>Aucune habitude prévue aujourd’hui</EmptyState>
                ) : (
                  <ul className="lh">
                    {rows.map((row) => {
                      const { id } = row.h;
                      return (
                        <HabitCard
                          key={id}
                          row={row}
                          busy={busy === id}
                          fresh={false}
                          failure={failure?.id === id ? failure : undefined}
                          onOpen={() => setSheet({ id, date: today })}
                          onAct={() => act(row)}
                          session={sessionOf(id)}
                          onFocus={() => setFocused(id)}
                        />
                      );
                    })}
                  </ul>
                )}
              </>
            )}
            <button type="button" onClick={() => open({ at: 'form' })} className={`${createButton} mt-5`}>
              <Icon name="plus" size={20} stroke={2.4} />
              Créer une habitude privée
            </button>
          </section>
        )}

        <div className="overflow-hidden rounded-card bg-surface">
          {([
            ['pen', 'Journal', () => open({ at: 'journal' })] as const,
            ...(none && archived?.length ? [['archive', 'Habitudes archivées', () => open({ at: 'manage' })] as const] : []),
          ]).map(([icon, label, go]) => (
            <button key={label} type="button" onClick={go} className="flex min-h-14 w-full items-center gap-4 border-line px-4 text-left text-base font-semibold text-ink hover:bg-hover [&+&]:border-t">
              <Icon name={icon} size={20} className="shrink-0 text-action-link" />
              {label}
              <Icon name="chevronRight" size={20} stroke={2} className="ml-auto shrink-0" />
            </button>
          ))}
        </div>
        <ExportCard />
      </div>
      {daySheet()}
      {key && rows.filter((r) => r.h.id === focused).map(({ h, log }) => (
        <FocusSession
          key={h.id}
          habit={h}
          log={log}
          busy={busy === h.id}
          error={failure?.id === h.id ? failure.text : undefined}
          actions={sessionOf(h.id)}
          autoStop={() => journal.stopPrivateTimer(key, h.id)}
          onClose={() => setFocused(undefined)}
        />
      ))}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="titre mb-3 text-xl text-ink">{title}</h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function ExportCard() {
  const action = useAsyncAction();
  // Relue à chaque rendu, donc aussi quand l'export se termine.
  const last = getLastPrivateBackupAt();
  return (
    <section className="rounded-card bg-surface p-4">
      <h2 className="text-base font-bold text-ink">Garder une copie</h2>
      <p className="mt-1 text-sm text-muted">
        Un fichier séparé de tes exports habituels, chiffré avec ton secret. {last
          ? `Dernière copie : ${format(parseISO(last), 'do MMMM yyyy', { locale: fr })}.`
          : 'C’est la seule copie possible de cet espace.'}
      </p>
      <button type="button" onClick={() => action.run(exportPrivateBackup)} disabled={action.busy} aria-busy={action.busy} className={`${secondaryButton} mt-3`}>
        {action.busy && <Spinner size={14} />}
        {action.busy ? 'Export en cours…' : 'Exporter'}
      </button>
      {action.error && <p className="mt-3 text-sm text-danger">{action.error}</p>}
    </section>
  );
}
