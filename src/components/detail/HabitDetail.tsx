import { useMemo, useRef, useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit } from '../../db/types.ts';
import {
  useLogsOfHabit,
  addQuantityValue,
  setNote,
  setQuantityValue,
  toggleChecklistItem,
} from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { useOptimisticCheckins } from '../../hooks/useOptimisticCheckins.ts';
import { applyPendingCheckins } from '../../lib/optimisticCheckins.ts';
import {
  startTimer,
  pauseTimer,
  resumeTimer,
  stopTimer,
  cancelTimer,
  pauseHabit,
  resumeHabit,
  setDay,
  useHabit,
} from '../../hooks/useHabits.ts';
import { describeWeek, getHabitStats, recentRecord } from '../../lib/streaks.ts';
import { formatProgress, progressPct, trackingOf, logsByDate } from '../../lib/tracking.ts';
import { describeFrequency, dayKey } from '../../lib/frequency.ts';
import { buildYearHeatmap } from '../../lib/heatmap.ts';
import { tint, cellStyle, INTENSITY_ALPHA } from '../../lib/color.ts';
import { DAY_STATE_LABELS, dayStates } from '../../lib/dayState.ts';
import { pauseOn } from '../../lib/pauses.ts';
import { Icon } from '../ui/Icon.tsx';
import { IconButton, clickableCard, pageWidth, secondaryButton } from '../ui/kit.tsx';
import { DayLegend } from '../habits/DayLegend.tsx';
import { PauseSheet } from '../habits/PauseSheet.tsx';
import { QuickEntrySheet } from '../habits/QuickEntrySheet.tsx';

interface HabitDetailProps {
  habit: Habit;
  onBack: () => void;
  onEdit: (habit: Habit) => void;
}

/** Écran Détail (Phase 2) : séries, complétions, heatmap 12 mois, valeur/note du jour. */
export function HabitDetail({ habit: opened, onBack, onEdit }: HabitDetailProps) {
  // `opened` date de l'ouverture : une pause posée ici ne s'y verrait pas.
  const habit = useHabit(opened.id) ?? opened;
  /* Une seule habitude est affichée : la lire par l'index `habitId` plutôt que de
     relire toute la table pour en jeter le reste. `useLiveQuery` rejoue sa
     requête à chaque écriture, donc chaque tap sur la grille payait l'historique
     de TOUTES les habitudes (mesuré : 50,9 ms contre 26,5 à 3 600 logs, et
     l'écart grandit avec le nombre d'habitudes). */
  const dbLogs = useLogsOfHabit(habit.id);
  /** Jour ciblé par la saisie rapide (yyyy-MM-dd), `null` = fermée. Aujourd'hui
   *  via le bouton « + », n'importe quel jour passé via un tap sur la heatmap. */
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  const [choosingPause, setChoosingPause] = useState(false);
  const tracking = trackingOf(habit);
  const today = useToday();
  const todayKey = dayKey(today);

  // Même check-in optimiste que l'accueil : cocher un jour de la heatmap doit
  // répondre au doigt, séries et compteurs recalculés dans la foulée.
  const checkins = useOptimisticCheckins(dbLogs);
  const allLogs = useMemo(
    () => (dbLogs ? applyPendingCheckins(dbLogs, checkins.pending, today) : undefined),
    [dbLogs, checkins.pending, today],
  );

  const { logs, stats, record, weekLabel, heatmap, todayLog } = useMemo(() => {
    // Plus de filtre par habitude : la requête ne rapporte que celle-ci.
    const logs = allLogs ?? [];
    const stats = getHabitStats(habit, logs, today);
    return {
      logs,
      stats,
      record: stats.current === 0 ? recentRecord(habit, logs, today) : null,
      weekLabel: describeWeek(habit, logsByDate(logs), today, today),
      heatmap: buildYearHeatmap(habit, logs, today, 53, stats.frozenDays),
      todayLog: logs.find((l) => l.date === todayKey),
    };
  }, [allLogs, habit, today, todayKey]);

  const pause = pauseOn(habit, todayKey);
  const states = useMemo(
    () => new Set(heatmap.weeks.flatMap((w) => w.days.map((c) => c.state))),
    [heatmap],
  );

  /** Tap sur un jour de la grille : aujourd'hui se coche d'un geste, tout autre jour
   *  ouvre la feuille (saisie, ou choix entre fait, passé et manqué). */
  function handleCellTap(date: string) {
    if (tracking.type === 'BOOLEAN' && date === todayKey) {
      // BOOLEAN : la seule présence d'un log fait la complétion. `logs` porte déjà
      // les taps en attente, deux taps rapides s'enchaînent donc correctement.
      checkins.toggle(habit.id, parseISO(date), !logs.some((l) => l.date === date));
    } else {
      setSheetFor(date);
    }
  }

  // La heatmap défile par défaut sur la période la plus récente (à droite).
  const heatScroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = heatScroll.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [heatmap]);

  return (
    <div>
      {/* L'en-tête prend la couleur de l'habitude : on sait où on est avant de lire.
          Au téléphone une carte arrondie, sur grand écran un bandeau bord à bord. */}
      <div className="rounded-b-sheet pb-6 text-on-color md:rounded-none" style={{ background: habit.color }}>
        <header className={`${pageWidth} flex items-center justify-between !px-2.5 py-2.5 md:min-h-[72px] md:!pl-5 md:!pr-7 xl:!pr-8 2xl:!pl-7 2xl:!pr-10`}>
          <div className="flex items-center gap-1.5">
            <IconButton icon="chevronLeft" label="Retour" onClick={onBack} className="text-on-color" />
            <span aria-hidden="true" className="hidden text-base font-medium md:block">Aujourd’hui</span>
          </div>
          <IconButton
            icon="pen"
            label="Modifier"
            labelled
            onClick={() => onEdit(habit)}
            className="text-on-color md:bg-on-color/10 md:hover:bg-on-color/20"
          />
        </header>
        <div className={`${pageWidth} md:flex md:items-end md:justify-between md:gap-10`}>
          <div className="flex min-w-0 items-center gap-5">
            <span className="hidden h-16 w-16 shrink-0 xl:h-20 xl:w-20 items-center justify-center rounded-card bg-on-color md:flex" style={{ color: habit.color }}>
              <Icon name={habit.icon} size={38} stroke={1.8} />
            </span>
            <div className="min-w-0">
              <h1 className="text-3xl font-extrabold leading-tight tracking-tight xl:text-4xl">{habit.name}</h1>
              <div className="mt-1 text-base font-medium">
                {[describeFrequency(habit.frequency), weekLabel].filter(Boolean).join(', ')}
              </div>
            </div>
          </div>
          <div className="mt-7 flex items-end gap-4 sm:gap-6 md:mt-0 md:shrink-0 md:gap-9">
            {/* Au lendemain d'un oubli, ce qui a été tenu plutôt qu'un zéro géant. */}
            {record ? (
              <Stat
                value={record.done}
                of={record.expected}
                label={weekLabel ? 'Dernières fois prévues' : 'Derniers jours prévus'}
                main
              />
            ) : (
              <Stat value={stats.current} label="Série actuelle" main />
            )}
            <Stat value={stats.best} label="Meilleure série" />
            <Stat value={stats.total} label="Complétions" />
          </div>
        </div>
      </div>

      <div className={`${pageWidth} flex flex-col gap-3 pb-8 pt-4 md:grid md:grid-cols-2 md:gap-4 md:pt-6 xl:grid-cols-3`}>
        {checkins.error && (
          <p role="alert" className="rounded-card bg-surface px-4 py-3 text-sm text-danger md:col-span-full">
            {checkins.error}
          </p>
        )}

        {/* Quantité, chrono ou étapes : la saisie du jour se fait aussi d'ici. */}
        {tracking.type !== 'BOOLEAN' && (
          <button
            onClick={() => setSheetFor(todayKey)}
            className={`relative isolate flex min-h-[72px] w-full items-center justify-between gap-3 overflow-hidden rounded-card bg-surface px-4 py-3 text-left ${clickableCard}`}
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 -z-10 transition-[width] duration-300"
              style={{
                width: `${progressPct(tracking, todayLog?.value)}%`,
                background: `color-mix(in srgb, ${habit.color} 32%, var(--color-surface))`,
              }}
            />
            <span className="text-ink">
              <span className="block text-sm">Aujourd’hui</span>
              <span className="block text-xl font-extrabold tracking-tight">
                {formatProgress(habit, todayLog?.value ?? 0)}
              </span>
            </span>
            <span className="flex min-h-11 items-center rounded-chip bg-ink px-4 text-sm font-semibold text-frame">
              {todayLog ? 'Modifier' : 'Saisir'}
            </span>
          </button>
        )}

        {stats.freezes > 0 && (
          <div className="flex items-center gap-3 rounded-card bg-surface px-4 py-3.5">
            <Icon name="snowflake" size={20} stroke={1.9} className="shrink-0 text-ink" />
            <span className="text-sm leading-snug text-muted">
              {stats.freezes === 1 ? '1 gel en réserve' : `${stats.freezes} gels en réserve`} :{' '}
              {weekLabel ? 'une fois manquée' : 'un jour manqué'} ne casse pas ta série.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card bg-surface px-4 py-3.5">
          <p className="min-w-[180px] flex-1 text-sm leading-snug text-muted">
            {pause ? (
              <>
                <span className="font-semibold text-ink">En pause.</span>{' '}
                {pause.until
                  ? `Reprise le ${format(parseISO(pause.until), 'EEEE d MMMM', { locale: fr })}, la série n’aura pas bougé.`
                  : 'La série t’attend, reprends quand tu veux.'}
              </>
            ) : (
              'Malade, en vacances ? Une pause garde ta série intacte.'
            )}
          </p>
          <button
            onClick={() => (pause ? void resumeHabit(habit.id) : setChoosingPause(true))}
            className={secondaryButton}
          >
            {pause ? 'Reprendre' : 'Mettre en pause'}
          </button>
        </div>

        {todayLog?.note && (
          <div className="rounded-card bg-surface p-4">
            <h2 className="text-sm font-semibold text-muted">Note du jour</h2>
            <p className="mt-1 text-base text-ink">{todayLog.note}</p>
          </div>
        )}

        {/* L'année, en pleine largeur : sur grand écran elle passe en premier. */}
        <div className="min-w-0 rounded-card bg-surface p-4 sm:p-5 md:order-first md:col-span-full xl:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-extrabold tracking-tight text-ink">12 derniers mois</h2>
            {/* « Fait / pas fait » n'a pas de degré : l'échelle n'y dirait rien. */}
            {tracking.type === 'QUANTITY' && (
              <div className="flex items-center gap-1 text-xs text-muted">
                <span className="mr-0.5">Atteint</span>
                {([1, 2, 3, 4] as const).map((level) => (
                  <span
                    key={level}
                    className="h-3.5 w-3.5 rounded-mark"
                    style={{ background: tint(habit.color, INTENSITY_ALPHA[level]) }}
                  />
                ))}
                <span className="ml-0.5">Doublé</span>
              </div>
            )}
          </div>

          <div ref={heatScroll} className="scrollarea overflow-x-auto">
            {/* Colonnes d'égale largeur, 16 px au moins : la grille défile au téléphone
                et s'étire jusqu'aux bords dès qu'elle a la place. */}
            <div className="min-w-[1007px] xl:min-w-0">
              <div className="relative mb-1.5 h-4">
                {heatmap.months.map((m) => (
                  <span
                    key={m.key}
                    className="absolute text-2xs text-muted"
                    style={{ left: `${(m.week / heatmap.weeks.length) * 100}%` }}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
              <div className="flex">
                {heatmap.weeks.map((wk) => (
                  <div key={wk.key} className="flex min-w-0 flex-1 flex-col gap-[3px] pr-[3px]">
                    {wk.days.map((cell) =>
                      cell.state === 'future' ? (
                        <span
                          key={cell.key}
                          className="aspect-square w-full rounded-mark"
                        />
                      ) : (
                        <button
                          key={cell.key}
                          onClick={() => handleCellTap(cell.date)}
                          aria-label={`${cell.state === 'done' ? 'Modifier' : 'Compléter'} le ${format(
                            parseISO(cell.date),
                            'd MMMM yyyy',
                            { locale: fr },
                          )} : ${DAY_STATE_LABELS[cell.state]}`}
                          title={`${format(parseISO(cell.date), 'EEE d MMM yyyy', { locale: fr })} : ${DAY_STATE_LABELS[cell.state]}`}
                          className="aspect-square w-full rounded-mark hover:outline-2 hover:outline-ink"
                          style={cellStyle(habit, cell)}
                        />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3">
            <DayLegend habit={habit} states={states} />
            <p className="text-sm text-muted">
              Choisis un jour pour corriger un oubli ou le passer : la série se recalcule aussitôt.
            </p>
          </div>
        </div>
      </div>

      {sheetFor && (
        <QuickEntrySheet
          habit={habit}
          todayLog={logs.find((l) => l.date === sheetFor)}
          forDate={parseISO(sheetFor)}
          day={{
            state: dayStates(habit, logsByDate(logs), today, stats.frozenDays)(parseISO(sheetFor)),
            streak: stats.current,
            onChoose: (choice) => setDay(habit.id, parseISO(sheetFor), choice),
          }}
          actions={{
            addQuantityValue: (amount, note) =>
              addQuantityValue(habit.id, parseISO(sheetFor), amount, note),
            setQuantityValue: (value, note) =>
              setQuantityValue(habit.id, parseISO(sheetFor), value, note),
            setNote: (note) => setNote(habit.id, parseISO(sheetFor), note),
            startTimer: () => startTimer(habit.id),
            pauseTimer: () => pauseTimer(habit.id),
            resumeTimer: () => resumeTimer(habit.id),
            stopTimer: (note) => stopTimer(habit.id, note),
            cancelTimer: () => cancelTimer(habit.id),
            toggleChecklistItem: (itemId) =>
              toggleChecklistItem(habit.id, parseISO(sheetFor), itemId),
          }}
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

function Stat({ value, of, label, main }: { value: number; of?: number; label: string; main?: boolean }) {
  return (
    <div className={main ? 'mr-auto' : ''}>
      <div
        className={`font-extrabold leading-none tracking-tighter whitespace-nowrap ${main ? (of === undefined ? 'text-7xl' : 'text-6xl') : 'text-3xl'}`}
      >
        {value}
        {of !== undefined && <span className="ml-2 text-xl font-bold tracking-tight">sur {of}</span>}
      </div>
      <div className="mt-1 text-sm font-medium">{label}</div>
    </div>
  );
}
