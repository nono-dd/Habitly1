import { useMemo, useState } from 'react';
import { subDays } from 'date-fns';
import type { Habit, HabitLog } from '../../db/types.ts';
import { useActiveHabits, useArchivedHabits, unarchiveHabit } from '../../hooks/useHabits.ts';
import { useAllLogs, toggleCheckin } from '../../hooks/useHabitLogs.ts';
import {
  isHabitDueOn,
  describeFrequency,
  formatTodayLabel,
  greeting,
  dayKey,
} from '../../lib/frequency.ts';
import { getCurrentStreak } from '../../lib/streaks.ts';
import { tint } from '../../lib/color.ts';
import { Icon } from '../ui/Icon.tsx';

type Variant = 'compact' | 'detailed';

interface HomeScreenProps {
  onOpenHabit: (habit: Habit) => void;
}

interface HabitMeta {
  done: boolean;
  streak: number;
  weekDates: Set<string>;
}

/** Écran « Aujourd'hui » : check-in du jour, validation en un tap. */
export function HomeScreen({ onOpenHabit }: HomeScreenProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = dayKey(today);
  const weekDays = useMemo(() => {
    const arr: string[] = [];
    for (let i = 6; i >= 0; i--) arr.push(dayKey(subDays(today, i)));
    return arr;
  }, [today]);

  const [variant, setVariant] = useState<Variant>('compact');

  const habits = useActiveHabits();
  const logs = useAllLogs();

  const logsByHabit = useMemo(() => {
    const m = new Map<string, HabitLog[]>();
    for (const l of logs ?? []) {
      const arr = m.get(l.habitId);
      if (arr) arr.push(l);
      else m.set(l.habitId, [l]);
    }
    return m;
  }, [logs]);

  const meta = useMemo(() => {
    const m = new Map<string, HabitMeta>();
    for (const habit of habits ?? []) {
      const hl = logsByHabit.get(habit.id) ?? [];
      const dates = new Set(hl.map((l) => l.date));
      m.set(habit.id, {
        done: dates.has(todayKey),
        streak: getCurrentStreak(habit, hl),
        weekDates: dates,
      });
    }
    return m;
  }, [habits, logsByHabit, todayKey]);

  const dueToday = useMemo(
    () => habits?.filter((h) => isHabitDueOn(h.frequency, today)),
    [habits, today],
  );

  const doneCount = dueToday?.filter((h) => meta.get(h.id)?.done).length ?? 0;
  const total = dueToday?.length ?? 0;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const loading = dueToday === undefined || logs === undefined;

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-3.5 pt-6 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
              {formatTodayLabel(today)}
            </div>
            <h1 className="mt-0.5 font-display text-[27px] font-semibold tracking-tight text-ink">
              {greeting(today)}
            </h1>
          </div>
          <ProgressRing pct={pct} done={doneCount} total={total} />
        </div>

        <div className="mt-4 inline-flex rounded-full border border-line bg-surface p-[3px]">
          <SegToggle label="Compact" active={variant === 'compact'} onClick={() => setVariant('compact')} />
          <SegToggle label="Détaillé" active={variant === 'detailed'} onClick={() => setVariant('detailed')} />
        </div>
      </header>

      <div className="flex flex-col gap-3 px-[18px] pb-7 pt-4">
        {loading ? (
          <p className="py-10 text-center text-sm text-faint">Chargement…</p>
        ) : dueToday.length === 0 ? (
          <EmptyToday hasHabits={(habits?.length ?? 0) > 0} />
        ) : (
          dueToday.map((habit) => {
            const m = meta.get(habit.id)!;
            return variant === 'compact' ? (
              <CompactRow
                key={habit.id}
                habit={habit}
                meta={m}
                onToggle={() => void toggleCheckin(habit.id, today)}
                onOpen={() => onOpenHabit(habit)}
              />
            ) : (
              <DetailedCard
                key={habit.id}
                habit={habit}
                meta={m}
                weekDays={weekDays}
                onToggle={() => void toggleCheckin(habit.id, today)}
                onOpen={() => onOpenHabit(habit)}
              />
            );
          })
        )}

        <ArchivedSection />
      </div>
    </div>
  );
}

/* ──────────────────────────── sous-composants ──────────────────────────── */

function ProgressRing({ pct, done, total }: { pct: number; done: number; total: number }) {
  return (
    <div
      className="flex h-[50px] w-[50px] items-center justify-center rounded-full"
      style={{ background: `conic-gradient(var(--color-accent) ${pct}%, var(--color-line) 0)` }}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-frame font-mono text-xs font-medium text-ink">
        {done}/{total}
      </div>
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

function IconChip({ habit, size }: { habit: Habit; size: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-xl"
      style={{ width: size, height: size, background: tint(habit.color), color: habit.color }}
    >
      <Icon name={habit.icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

function ToggleCircle({ done, size, onClick }: { done: boolean; size: number; onClick: () => void }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-pressed={done}
      aria-label={done ? 'Annuler la validation' : 'Valider'}
      className="shrink-0"
    >
      {done ? (
        <span
          className="flex items-center justify-center rounded-full bg-accent text-frame [animation:pop_.28s_ease]"
          style={{ width: size, height: size }}
        >
          <Icon name="check" size={Math.round(size * 0.52)} stroke={2.5} />
        </span>
      ) : (
        <span
          className="block rounded-full border-2 border-ring-empty"
          style={{ width: size, height: size }}
        />
      )}
    </button>
  );
}

function StreakPill({ streak }: { streak: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 py-[3px] pl-1.5 pr-2.5 text-accent">
      <Icon name="flame" size={12} stroke={1.9} />
      <span className="font-mono text-xs font-medium">{streak} j</span>
    </span>
  );
}

function CompactRow({
  habit,
  meta,
  onToggle,
  onOpen,
}: {
  habit: Habit;
  meta: HabitMeta;
  onToggle: () => void;
  onOpen: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      className="flex cursor-pointer items-center gap-3.5 rounded-[18px] border border-line bg-surface px-[15px] py-[13px]"
    >
      <IconChip habit={habit} size={40} />
      <div className="min-w-0 flex-1">
        <div className="text-[15px] font-medium text-ink">{habit.name}</div>
        <div className="mt-1.5 flex items-center gap-2">
          {meta.streak > 0 ? (
            <StreakPill streak={meta.streak} />
          ) : (
            <span className="text-xs text-faint">Aucune série</span>
          )}
          <span className="text-xs text-faint">·</span>
          <span className="text-xs text-faint">{describeFrequency(habit.frequency)}</span>
        </div>
      </div>
      <ToggleCircle done={meta.done} size={32} onClick={onToggle} />
    </div>
  );
}

function DetailedCard({
  habit,
  meta,
  weekDays,
  onToggle,
  onOpen,
}: {
  habit: Habit;
  meta: HabitMeta;
  weekDays: string[];
  onToggle: () => void;
  onOpen: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      className="flex cursor-pointer flex-col gap-3.5 rounded-[20px] border border-line bg-surface px-[17px] pb-[15px] pt-[17px]"
    >
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <IconChip habit={habit} size={44} />
          <div className="min-w-0">
            <div className="text-base font-medium text-ink">{habit.name}</div>
            <div className="mt-0.5 text-xs text-faint">{describeFrequency(habit.frequency)}</div>
          </div>
        </div>
        <ToggleCircle done={meta.done} size={34} onClick={onToggle} />
      </div>

      <div className="flex items-end justify-between">
        {meta.streak > 0 ? (
          <div className="flex items-baseline gap-1.5">
            <Icon name="flame" size={16} stroke={1.9} color="#7C8BFF" className="self-center" />
            <span className="font-mono text-[26px] font-medium leading-none text-accent">
              {meta.streak}
            </span>
            <span className="text-xs text-muted">jours de suite</span>
          </div>
        ) : (
          <span className="text-[13px] text-faint">Commence aujourd’hui</span>
        )}
        <div className="flex items-center gap-[5px]">
          {weekDays.map((d, i) => {
            const filled = meta.weekDates.has(d);
            const isToday = i === weekDays.length - 1;
            return (
              <span
                key={d}
                className="h-[9px] w-[9px] rounded-full"
                style={{
                  background: filled ? 'var(--color-accent)' : 'var(--color-line)',
                  boxShadow: isToday
                    ? `0 0 0 2px var(--color-surface), 0 0 0 3px ${filled ? 'var(--color-accent)' : 'var(--color-ring-empty)'}`
                    : 'none',
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function EmptyToday({ hasHabits }: { hasHabits: boolean }) {
  return (
    <div className="rounded-[18px] border border-dashed border-line py-12 text-center text-sm text-faint">
      {hasHabits ? 'Rien de prévu aujourd’hui. 🎉' : 'Aucune habitude. Touche + pour commencer.'}
    </div>
  );
}

function ArchivedSection() {
  const archived = useArchivedHabits();
  const [open, setOpen] = useState(false);

  if (!archived || archived.length === 0) return null;

  return (
    <div className="mt-2 flex flex-col gap-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 self-start text-xs font-medium text-faint hover:text-muted"
      >
        <Icon name="archive" size={14} />
        Archivées ({archived.length}) {open ? '▾' : '▸'}
      </button>
      {open &&
        archived.map((habit) => (
          <div
            key={habit.id}
            className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface/60 px-[15px] py-[11px] opacity-70"
          >
            <IconChip habit={habit} size={36} />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink">{habit.name}</div>
              <div className="mt-0.5 text-xs text-faint">{describeFrequency(habit.frequency)}</div>
            </div>
            <button
              onClick={() => void unarchiveHabit(habit.id)}
              className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink"
            >
              Restaurer
            </button>
          </div>
        ))}
    </div>
  );
}
