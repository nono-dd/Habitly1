import { useMemo, useRef, useEffect } from 'react';
import type { Habit } from '../../db/types.ts';
import { useAllLogs } from '../../hooks/useHabitLogs.ts';
import { getHabitStats } from '../../lib/streaks.ts';
import { describeFrequency } from '../../lib/frequency.ts';
import { buildYearHeatmap, type HeatCell } from '../../lib/heatmap.ts';
import { tint } from '../../lib/color.ts';
import { Icon } from '../ui/Icon.tsx';

interface HabitDetailProps {
  habit: Habit;
  onBack: () => void;
  onEdit: (habit: Habit) => void;
}

const CELL_COLOR: Record<HeatCell['state'], string> = {
  filled: 'var(--color-accent)',
  empty: '#262A33',
  future: '#191B21',
};

/** Écran Détail (Phase 2) : séries, complétions et heatmap 12 mois. */
export function HabitDetail({ habit, onBack, onEdit }: HabitDetailProps) {
  const allLogs = useAllLogs();

  const { stats, heatmap } = useMemo(() => {
    const logs = (allLogs ?? []).filter((l) => l.habitId === habit.id);
    const logged = new Set(logs.map((l) => l.date));
    return {
      stats: getHabitStats(habit, logs),
      heatmap: buildYearHeatmap(logged, new Date()),
    };
  }, [allLogs, habit]);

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

        <div className="mb-[22px] grid grid-cols-3 gap-2.5">
          <StatCard value={stats.current} label="Série actuelle" accent />
          <StatCard value={stats.best} label="Meilleure série" />
          <StatCard value={stats.total} label="Complétions" />
        </div>

        <div className="rounded-[18px] border border-line bg-surface px-4 py-[18px]">
          <div className="mb-3.5 flex items-center justify-between">
            <div className="text-sm font-semibold text-ink">12 derniers mois</div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-faint">Fait</span>
              <span className="h-[11px] w-[11px] rounded-[3px] bg-accent" />
              <span className="h-[11px] w-[11px] rounded-[3px]" style={{ background: '#262A33' }} />
              <span className="text-[11px] text-faint">non</span>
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
                    {wk.days.map((cell) => (
                      <span
                        key={cell.key}
                        className="h-[11px] w-[11px] rounded-[3px]"
                        style={{ background: CELL_COLOR[cell.state] }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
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
