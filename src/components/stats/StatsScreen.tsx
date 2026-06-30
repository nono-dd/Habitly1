import { useMemo } from 'react';
import { BarChart, Bar, Cell, XAxis, LabelList, ResponsiveContainer } from 'recharts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { useAllLogs, groupLogDates } from '../../hooks/useHabitLogs.ts';
import { completionRates, weeklyCompletion } from '../../lib/stats.ts';

/** Écran Stats (Phase 2) : taux de complétion par habitude + barres hebdomadaires. */
export function StatsScreen() {
  const habits = useActiveHabits();
  const logs = useAllLogs();

  const ref = useMemo(() => new Date(), []);

  const rates = useMemo(() => {
    if (!habits || !logs) return undefined;
    return completionRates(habits, groupLogDates(logs), ref);
  }, [habits, logs, ref]);

  const weekly = useMemo(() => {
    if (!habits || !logs) return undefined;
    return weeklyCompletion(habits, logs, ref);
  }, [habits, logs, ref]);

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-4 pt-6 backdrop-blur-xl">
        <h1 className="font-display text-[25px] font-semibold tracking-tight text-ink">Statistiques</h1>
        <div className="mt-0.5 text-[13px] text-muted">30 derniers jours</div>
      </header>

      <div className="flex flex-col gap-4 px-[18px] pb-7 pt-5">
        <div className="rounded-[18px] border border-line bg-surface px-4 py-[18px]">
          <div className="mb-4 text-sm font-semibold text-ink">Taux de complétion par habitude</div>
          {!rates ? (
            <p className="text-sm text-faint">Chargement…</p>
          ) : rates.length === 0 ? (
            <p className="text-sm text-faint">Aucune habitude.</p>
          ) : (
            rates.map((r) => (
              <div key={r.habit.id} className="mb-3.5 flex items-center gap-3 last:mb-0">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: r.habit.color }}
                />
                <span className="w-24 shrink-0 truncate text-[13px] text-[#D7D8DC]">
                  {r.habit.name}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#23262E]">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${r.pct}%` }}
                  />
                </div>
                <span className="w-9 shrink-0 text-right font-mono text-xs text-muted">
                  {r.pct}%
                </span>
              </div>
            ))
          )}
        </div>

        <div className="rounded-[18px] border border-line bg-surface px-4 py-[18px]">
          <div className="text-sm font-semibold text-ink">Complétion par semaine</div>
          <div className="mb-4 mt-1.5 text-xs text-faint">Toutes habitudes confondues</div>
          {weekly && (
            <div className="h-[140px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekly} margin={{ top: 16, right: 0, bottom: 0, left: 0 }}>
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                    tick={{ fill: '#6E7079', fontSize: 9.5, fontFamily: 'JetBrains Mono, monospace' }}
                  />
                  <Bar dataKey="pct" radius={[6, 6, 3, 3]} maxBarSize={24}>
                    <LabelList
                      dataKey="pct"
                      position="top"
                      fill="#A5A7AE"
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                    />
                    {weekly.map((b, i) => (
                      <Cell key={b.key} fill={i === weekly.length - 1 ? '#7C8BFF' : '#3A4150'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
