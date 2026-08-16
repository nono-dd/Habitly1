import { useMemo, useRef, useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit } from '../../db/types.ts';
import {
  useLogsOfHabit,
  addQuantityValue,
  setNote,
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
} from '../../hooks/useHabits.ts';
import { getHabitStats } from '../../lib/streaks.ts';
import { formatProgress, trackingOf } from '../../lib/tracking.ts';
import { describeFrequency, dayKey } from '../../lib/frequency.ts';
import { buildYearHeatmap } from '../../lib/heatmap.ts';
import { tint, cellColor, INTENSITY_ALPHA } from '../../lib/color.ts';
import { Icon } from '../ui/Icon.tsx';
import { QuickEntrySheet } from '../habits/QuickEntrySheet.tsx';

interface HabitDetailProps {
  habit: Habit;
  onBack: () => void;
  onEdit: (habit: Habit) => void;
}

/** Écran Détail (Phase 2) : séries, complétions, heatmap 12 mois, valeur/note du jour. */
export function HabitDetail({ habit, onBack, onEdit }: HabitDetailProps) {
  /* Une seule habitude est affichée : la lire par l'index `habitId` plutôt que de
     relire toute la table pour en jeter le reste. `useLiveQuery` rejoue sa
     requête à chaque écriture, donc chaque tap sur la grille payait l'historique
     de TOUTES les habitudes (mesuré : 50,9 ms contre 26,5 à 3 600 logs, et
     l'écart grandit avec le nombre d'habitudes). */
  const dbLogs = useLogsOfHabit(habit.id);
  /** Jour ciblé par la saisie rapide (yyyy-MM-dd), `null` = fermée. Aujourd'hui
   *  via le bouton « + », n'importe quel jour passé via un tap sur la heatmap. */
  const [sheetFor, setSheetFor] = useState<string | null>(null);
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

  const { logs, stats, heatmap, todayLog } = useMemo(() => {
    // Plus de filtre par habitude : la requête ne rapporte que celle-ci.
    const logs = allLogs ?? [];
    return {
      logs,
      stats: getHabitStats(habit, logs, today),
      heatmap: buildYearHeatmap(habit, logs, today),
      todayLog: logs.find((l) => l.date === todayKey),
    };
  }, [allLogs, habit, today, todayKey]);

  /** Tap sur un jour de la heatmap : BOOLEAN bascule immédiatement (réversible
   *  d'un second tap), QUANTITY ouvre la saisie pour ce jour-là. */
  function handleCellTap(date: string) {
    if (tracking.type === 'BOOLEAN') {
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
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line-soft bg-frame/85 px-3.5 py-4 backdrop-blur-xl">
        <button
          onClick={onBack}
          aria-label="Retour"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="chevronLeft" size={22} stroke={1.8} />
        </button>
        <div className="truncate text-[15px] font-medium text-ink">{habit.name}</div>
        <button
          onClick={() => onEdit(habit)}
          aria-label="Modifier"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="pen" size={18} stroke={1.7} />
        </button>
      </header>

      <div className="px-5 pb-8 pt-[22px]">
        {checkins.error && (
          <p className="mb-4 rounded-[14px] border border-[#E0709A]/40 bg-[#E0709A]/10 px-4 py-2.5 text-[13px] text-ink">
            {checkins.error}
          </p>
        )}

        <div className="mb-[22px] flex items-center gap-3.5">
          <span
            className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-2xl"
            style={{ background: tint(habit.color), color: habit.color }}
          >
            <Icon name={habit.icon} size={26} />
          </span>
          <div className="min-w-0">
            <div className="font-display text-[22px] font-semibold leading-tight tracking-tight text-ink">
              {habit.name}
            </div>
            <div className="mt-1 text-[13px] text-faint">{describeFrequency(habit.frequency)}</div>
          </div>
        </div>

        {/* CHECKLIST comme QUANTITY : sans ce cas, une habitude à étapes n'avait
            aucun point d'entrée vers la saisie du jour depuis cette fiche — il
            fallait passer par un tap sur la heatmap pour cocher ses étapes. */}
        {tracking.type !== 'BOOLEAN' && (
          <button
            onClick={() => setSheetFor(todayKey)}
            className="mb-[22px] flex w-full items-center justify-between rounded-[18px] border border-line bg-surface p-4 text-left"
          >
            <div>
              <div className="text-xs text-faint">Aujourd’hui</div>
              <div className="mt-1 font-mono text-lg font-medium text-ink">
                {formatProgress(habit, todayLog?.value ?? 0)}
              </div>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-frame">
              <Icon name="plus" size={18} stroke={2} />
            </span>
          </button>
        )}

        <div className="mb-[22px] grid grid-cols-3 gap-2.5">
          <StatCard value={stats.current} label="Série actuelle" accent />
          <StatCard value={stats.best} label="Meilleure série" />
          <StatCard value={stats.total} label="Complétions" />
        </div>

        {stats.freezes > 0 && (
          <div className="mb-[22px] flex items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-3">
            <Icon name="snowflake" size={17} stroke={1.7} className="shrink-0 text-accent" />
            <span className="text-[13px] leading-snug text-muted">
              {stats.freezes === 1 ? '1 gel de série en réserve' : `${stats.freezes} gels de série en réserve`}
              {' '}— un jour manqué ne cassera pas ta série.
            </span>
          </div>
        )}

        {todayLog?.note && (
          <div className="mb-[22px] rounded-[18px] border border-line bg-surface p-4">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs text-faint">
              <Icon name="pen" size={12} stroke={1.7} />
              Note du jour
            </div>
            <p className="text-sm text-ink">{todayLog.note}</p>
          </div>
        )}

        <div className="rounded-[18px] border border-line bg-surface px-4 py-[18px]">
          <div className="mb-3.5 flex items-center justify-between">
            <div className="text-sm font-semibold text-ink">12 derniers mois</div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-faint">Moins</span>
              {([1, 2, 3, 4] as const).map((level) => (
                <span
                  key={level}
                  className="h-[11px] w-[11px] rounded-[3px]"
                  style={{ background: tint(habit.color, INTENSITY_ALPHA[level]) }}
                />
              ))}
              <span className="text-[11px] text-faint">Plus</span>
            </div>
          </div>

          <div ref={heatScroll} className="scrollarea overflow-x-auto">
            <div className="min-w-max">
              <div className="relative mb-1.5 h-3.5">
                {heatmap.months.map((m) => (
                  <span
                    key={m.key}
                    className="absolute font-mono text-[10px] text-faint"
                    style={{ left: m.left }}
                  >
                    {m.label}
                  </span>
                ))}
              </div>
              <div className="flex gap-[3px]">
                {heatmap.weeks.map((wk) => (
                  <div key={wk.key} className="flex flex-col gap-[3px]">
                    {wk.days.map((cell) =>
                      cell.state === 'future' ? (
                        <span
                          key={cell.key}
                          className="h-[11px] w-[11px] rounded-[3px]"
                          style={{ background: cellColor(habit, cell) }}
                        />
                      ) : (
                        <button
                          key={cell.key}
                          onClick={() => handleCellTap(cell.date)}
                          aria-label={`${cell.state === 'filled' ? 'Modifier' : 'Compléter'} le ${format(
                            parseISO(cell.date),
                            'd MMMM yyyy',
                            { locale: fr },
                          )}`}
                          title={format(parseISO(cell.date), 'EEE d MMM yyyy', { locale: fr })}
                          className="h-[11px] w-[11px] rounded-[3px] transition-transform hover:scale-125 hover:ring-1 hover:ring-ink/40"
                          style={{ background: cellColor(habit, cell) }}
                        />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-faint">
            Touche un jour pour corriger un oubli — la série se recalcule aussitôt.
          </p>
        </div>
      </div>

      {sheetFor && (
        <QuickEntrySheet
          habit={habit}
          todayLog={logs.find((l) => l.date === sheetFor)}
          forDate={parseISO(sheetFor)}
          actions={{
            addQuantityValue: (amount, note) =>
              addQuantityValue(habit.id, parseISO(sheetFor), amount, note),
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
    </div>
  );
}

function StatCard({ value, label, accent }: { value: number; label: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-3 py-[15px] text-center">
      <div
        className={`font-mono text-[30px] font-medium leading-none ${accent ? 'text-accent' : 'text-ink'}`}
      >
        {value}
      </div>
      <div className="mt-1.5 text-[11px] text-muted">{label}</div>
    </div>
  );
}
