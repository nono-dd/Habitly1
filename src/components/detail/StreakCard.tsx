import { useMemo } from 'react';
import type { Habit, HabitLog } from '../../db/types.ts';
import { countsTimes, getHabitStats, recentRecord } from '../../lib/streaks.ts';
import { Icon } from '../ui/Icon.tsx';

/** Série en cours, record et total d'une habitude. */
export function StreakCard({ habit, logs, today }: { habit: Habit; logs: HabitLog[]; today: Date }) {
  const { stats, record } = useMemo(() => {
    const stats = getHabitStats(habit, logs, today);
    return { stats, record: stats.current === 0 ? recentRecord(habit, logs, today) : null };
  }, [habit, logs, today]);

  return (
    <section className="rounded-card bg-surface p-4">
      <h2 className="text-base font-bold text-ink">Série</h2>
      <div className="mt-3 flex items-end gap-6">
        {/* Au lendemain d'un oubli, ce qui a été tenu plutôt qu'un zéro géant. */}
        {record ? (
          <Stat value={record.done} of={record.expected} label={countsTimes(habit) ? 'Dernières fois prévues' : 'Derniers jours prévus'} main />
        ) : (
          <Stat value={stats.current} label="Série actuelle" main />
        )}
        <Stat value={stats.best} label="Meilleure série" />
        <Stat value={stats.total} label="Complétions" />
      </div>
      {stats.freezes > 0 && (
        <p className="mt-4 flex items-start gap-3 border-t border-line pt-3 text-sm leading-snug text-muted">
          <Icon name="snowflake" size={20} className="shrink-0 text-ink" />
          <span>
            {stats.freezes === 1 ? '1 gel en réserve' : `${stats.freezes} gels en réserve`} :{' '}
            {countsTimes(habit) ? 'une fois manquée' : 'un jour manqué'} ne casse pas ta série.
          </span>
        </p>
      )}
    </section>
  );
}

function Stat({ value, of, label, main }: { value: number; of?: number; label: string; main?: boolean }) {
  return (
    <div className={main ? 'mr-auto' : ''}>
      <div className={`titre whitespace-nowrap leading-none text-ink ${main ? 'text-5xl' : 'text-2xl'}`}>
        {value}
        {of !== undefined && <span className="ml-2 text-lg">sur {of}</span>}
      </div>
      <div className="mt-1.5 text-sm text-muted">{label}</div>
    </div>
  );
}
