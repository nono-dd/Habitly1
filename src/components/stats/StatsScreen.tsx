import { useMemo, useState, type CSSProperties } from 'react';
import { addMonths, startOfMonth, subDays } from 'date-fns';
import { BarChart, Bar, Cell, XAxis, LabelList, ResponsiveContainer } from 'recharts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { useAllLogs, groupLogDates } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { completionRates, weeklyCompletion, dailyCompletionRatio, weekdayCompletionRates, globalTrend } from '../../lib/stats.ts';
import { habitCorrelations, CORRELATION_WINDOW_DAYS } from '../../lib/correlations.ts';
import { scanStreaks } from '../../lib/streaks.ts';
import { buildMonthCalendar, type MonthDayCell } from '../../lib/heatmap.ts';
import { isDayComplete } from '../../lib/tracking.ts';
import { WEEKDAYS_ORDERED, WEEKDAY_INITIALS, dayKey } from '../../lib/frequency.ts';
import { Icon } from '../ui/Icon.tsx';

/** Fenêtres d'analyse proposées (jours). */
const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];

/** Écran Stats : vue d'ensemble sur période au choix, complétion par habitude
 *  (avec tendance), corrélations entre habitudes, heatmap mensuel, meilleurs/
 *  pires jours de la semaine, barres hebdomadaires. */
export function StatsScreen({ onOpenActivity }: { onOpenActivity: () => void }) {
  const habits = useActiveHabits();
  const logs = useAllLogs();

  const ref = useToday();
  const [period, setPeriod] = useState<Period>(30);
  const [monthOffset, setMonthOffset] = useState(0);
  const monthRef = useMemo(() => addMonths(startOfMonth(ref), monthOffset), [ref, monthOffset]);

  // Regroupement partagé par toutes les agrégations ci-dessous : un seul
  // passage sur `logs`, pas un par carte.
  const byHabit = useMemo(() => (logs ? groupLogDates(logs) : undefined), [logs]);

  const rates = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return completionRates(habits, byHabit, ref, period);
  }, [habits, byHabit, ref, period]);

  // Même calcul sur la fenêtre PRÉCÉDENTE : donne la tendance par habitude.
  const prevRates = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    const prev = completionRates(habits, byHabit, subDays(ref, period), period);
    return new Map(prev.map((r) => [r.habit.id, r.pct]));
  }, [habits, byHabit, ref, period]);

  const weekly = useMemo(() => {
    if (!habits || !logs) return undefined;
    return weeklyCompletion(habits, logs, ref);
  }, [habits, logs, ref]);

  const monthCalendar = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return buildMonthCalendar(monthRef, (date) => dailyCompletionRatio(habits, byHabit, date), ref);
  }, [habits, byHabit, monthRef, ref]);

  const weekdayRates = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return weekdayCompletionRates(habits, byHabit, ref, period);
  }, [habits, byHabit, ref, period]);

  const trend = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return globalTrend(habits, byHabit, ref, period);
  }, [habits, byHabit, ref, period]);

  /** Cartes résumé : jours parfaits, check-ins réussis, record de série. */
  const summary = useMemo(() => {
    if (!habits || !byHabit || !logs) return undefined;
    let perfectDays = 0;
    let checkins = 0;
    for (let i = 0; i < period; i++) {
      const ratio = dailyCompletionRatio(habits, byHabit, subDays(ref, i));
      if (ratio === 100) perfectDays++;
    }
    // Check-ins réussis sur la période : jours complets, toutes habitudes.
    for (const habit of habits) {
      const byDate = byHabit.get(habit.id);
      if (!byDate) continue;
      for (let i = 0; i < period; i++) {
        if (isDayComplete(habit, byDate.get(dayKey(subDays(ref, i))))) checkins++;
      }
    }
    // Record de série toutes habitudes confondues (meilleure série historique).
    const logsByHabitArr = new Map<string, typeof logs>();
    for (const log of logs) {
      const arr = logsByHabitArr.get(log.habitId);
      if (arr) arr.push(log);
      else logsByHabitArr.set(log.habitId, [log]);
    }
    let bestStreak = 0;
    for (const habit of habits) {
      const scan = scanStreaks(habit, logsByHabitArr.get(habit.id) ?? [], ref);
      if (scan.best > bestStreak) bestStreak = scan.best;
    }
    return { perfectDays, checkins, bestStreak };
  }, [habits, byHabit, logs, ref, period]);

  // Corrélations : fenêtre fixe de 90 jours (plus l'échantillon est large,
  // moins le phi est du bruit), indépendante du sélecteur de période.
  const correlations = useMemo(() => {
    if (!habits || !byHabit || habits.length < 2) return undefined;
    return habitCorrelations(habits, byHabit, ref).slice(0, 3);
  }, [habits, byHabit, ref]);

  const { bestDay, worstDay } = useMemo(() => {
    const withData = weekdayRates?.filter((w) => w.sampleSize > 0) ?? [];
    if (withData.length === 0) return { bestDay: undefined, worstDay: undefined };
    return {
      bestDay: withData.reduce((a, b) => (b.pct > a.pct ? b : a)),
      worstDay: withData.reduce((a, b) => (b.pct < a.pct ? b : a)),
    };
  }, [weekdayRates]);

  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-line-soft bg-frame/85 px-5 pb-4 pt-6 backdrop-blur-xl">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">Statistiques</h1>
            <div className="mt-0.5 text-sm text-muted">{period} derniers jours</div>
          </div>
          <div className="inline-flex rounded-full border border-line bg-surface p-1">
            {PERIODS.map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                aria-pressed={period === p}
                className={`rounded-full px-3 py-2 font-mono text-xs font-medium transition-colors ${
                  period === p ? 'bg-ink text-frame' : 'text-muted'
                }`}
              >
                {p} j
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Dès que le cadre s'élargit (md) : tableau de bord sur deux colonnes — chaque
          carte garde la largeur pour laquelle elle est dessinée (le calendrier mensuel
          étiré sur 700 px donnerait des cellules énormes). `items-start` évite que les
          cartes d'une même rangée s'étirent à la hauteur de la plus haute. */}
      <div className="flex flex-col gap-4 px-5 pb-7 pt-5 md:grid md:grid-cols-2 md:items-start">
        {trend && (
          <div className="rounded-card border border-line bg-surface px-4 py-5 md:col-span-2">
            <div className="text-sm font-semibold text-ink">Vue d’ensemble</div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="font-mono text-3xl font-medium leading-none text-accent">
                {trend.pct}%
              </span>
              {trend.deltaPct !== null && trend.deltaPct !== 0 && (
                <span
                  className={`inline-flex items-center gap-0.5 text-xs font-medium ${
                    trend.deltaPct > 0 ? 'text-accent' : 'text-faint'
                  }`}
                >
                  <Icon
                    name={trend.deltaPct > 0 ? 'chevronUp' : 'chevronDown'}
                    size={13}
                    stroke={2}
                    className="self-center"
                  />
                  {trend.deltaPct > 0 ? '+' : ''}
                  {trend.deltaPct} pts vs les {period} jours précédents
                </span>
              )}
            </div>
            {bestDay && (
              <p className="mt-2 text-sm text-muted">
                Ton meilleur jour : <span className="text-ink">{bestDay.label}</span> ({bestDay.pct}
                %{worstDay && worstDay.weekday !== bestDay.weekday
                  ? `) — le plus dur : ${worstDay.label} (${worstDay.pct}%`
                  : ''}
                ).
              </p>
            )}
          </div>
        )}

        {summary && (
          <div className="grid grid-cols-3 gap-2.5 md:col-span-2">
            <SummaryCard value={summary.checkins} label="Check-ins" icon="check" />
            <SummaryCard value={summary.perfectDays} label="Jours parfaits" icon="sparkles" accent />
            <SummaryCard value={summary.bestStreak} label="Record série" icon="flame" />
          </div>
        )}

        <div className="rounded-card border border-line bg-surface px-4 py-5">
          <div className="mb-4 text-sm font-semibold text-ink">Taux de complétion par habitude</div>
          {!rates ? (
            <p className="text-sm text-faint">Chargement…</p>
          ) : rates.length === 0 ? (
            <p className="text-sm text-faint">Aucune habitude.</p>
          ) : (
            rates.map((r) => {
              const prev = prevRates?.get(r.habit.id);
              const delta = prev === undefined ? null : r.pct - prev;
              return (
                <div key={r.habit.id} className="mb-3.5 flex items-center gap-3 last:mb-0">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: r.habit.color }}
                  />
                  <span className="w-24 shrink-0 truncate text-sm text-[#D7D8DC]">
                    {r.habit.name}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#23262E]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${r.pct}%`, background: r.habit.color }}
                    />
                  </div>
                  <span className="w-9 shrink-0 text-right font-mono text-xs text-muted">
                    {r.pct}%
                  </span>
                  <span
                    className={`w-8 shrink-0 text-right font-mono text-2xs ${
                      delta === null || delta === 0
                        ? 'text-faint'
                        : delta > 0
                          ? 'text-accent'
                          : 'text-[#E0709A]'
                    }`}
                    title={`vs les ${period} jours précédents`}
                  >
                    {delta === null || delta === 0 ? '—' : `${delta > 0 ? '+' : ''}${delta}`}
                  </span>
                </div>
              );
            })
          )}
        </div>

        {correlations && (
          <div className="rounded-card border border-line bg-surface px-4 py-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Icon name="link" size={15} stroke={1.8} className="text-accent" />
              Corrélations
            </div>
            <div className="mb-3 mt-1.5 text-xs text-faint">
              Tes habitudes qui vont ensemble · {CORRELATION_WINDOW_DAYS} derniers jours
            </div>
            {correlations.length === 0 ? (
              <p className="text-sm text-faint">
                Pas encore de lien net entre tes habitudes — reviens quand tu auras plus
                d’historique.
              </p>
            ) : (
              <div className="flex flex-col gap-3">
                {correlations.map((c) => (
                  <div
                    key={`${c.a.id}-${c.b.id}`}
                    className="rounded-xl border border-line bg-surface-2/40 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-1.5 text-sm text-ink">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <span className="h-2 w-2 rounded-full" style={{ background: c.a.color }} />
                        {c.a.name}
                      </span>
                      <Icon
                        name={c.phi > 0 ? 'link' : 'x'}
                        size={12}
                        stroke={2}
                        className={c.phi > 0 ? 'text-accent' : 'text-[#E0709A]'}
                      />
                      <span className="inline-flex items-center gap-1 font-medium">
                        <span className="h-2 w-2 rounded-full" style={{ background: c.b.color }} />
                        {c.b.name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {c.phi > 0 ? (
                        <>
                          Quand tu fais « {c.a.name} », tu fais aussi « {c.b.name} » {c.pctWhenA} %
                          du temps (contre {c.pctWhenNotA} % sinon).
                        </>
                      ) : (
                        <>
                          Quand tu fais « {c.a.name} », « {c.b.name} » tombe à {c.pctWhenA} % de
                          réussite (contre {c.pctWhenNotA} % sinon).
                        </>
                      )}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="rounded-card border border-line bg-surface px-4 py-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="text-sm font-semibold text-ink">
              {monthCalendar ? monthCalendar.monthLabel : 'Heatmap mensuel'}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setMonthOffset((o) => o - 1)}
                aria-label="Mois précédent"
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-ink"
              >
                <Icon name="chevronLeft" size={16} stroke={1.8} />
              </button>
              <button
                onClick={() => setMonthOffset((o) => Math.min(0, o + 1))}
                disabled={monthOffset >= 0}
                aria-label="Mois suivant"
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-ink disabled:opacity-30 disabled:hover:text-muted"
              >
                <Icon name="chevronRight" size={16} stroke={1.8} />
              </button>
            </div>
          </div>

          {!monthCalendar ? (
            <p className="text-sm text-faint">Chargement…</p>
          ) : (
            <div className="flex flex-col gap-1">
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAYS_ORDERED.map((wd) => (
                  <span key={wd} className="text-center font-mono text-2xs text-faint">
                    {WEEKDAY_INITIALS[wd]}
                  </span>
                ))}
              </div>
              {monthCalendar.weeks.map((week) => (
                <div key={week.key} className="grid grid-cols-7 gap-1">
                  {week.days.map((day) => (
                    <span key={day.key} className="aspect-square rounded-[4px]" style={monthCellStyle(day)} />
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-card border border-line bg-surface px-4 py-5">
          <div className="text-sm font-semibold text-ink">Meilleurs / pires jours</div>
          <div className="mb-4 mt-1.5 text-xs text-faint">
            {bestDay && worstDay
              ? `Meilleur : ${bestDay.label} · ${bestDay.pct}% — Plus dur : ${worstDay.label} · ${worstDay.pct}%`
              : `${period} derniers jours`}
          </div>
          {!weekdayRates ? (
            <p className="text-sm text-faint">Chargement…</p>
          ) : weekdayRates.every((w) => w.sampleSize === 0) ? (
            <p className="text-sm text-faint">Pas encore assez de données.</p>
          ) : (
            <div className="h-[140px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekdayRates} margin={{ top: 16, right: 0, bottom: 0, left: 0 }}>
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
                    {weekdayRates.map((w) => (
                      <Cell key={w.weekday} fill={w.weekday === bestDay?.weekday ? '#7C8BFF' : '#3A4150'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-card border border-line bg-surface px-4 py-5">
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

        {/* Entrée vers le fil d'activité. Il a quitté la barre du bas (cf.
            layout/tabs.ts) : à six destinations plus le bouton de création, les
            libellés touchaient le bord à 320 px. Sa place est ici — Stats et
            Activité regardent tous deux en arrière, l'un agrégé, l'autre
            détaillé. Le rail latéral, lui, y mène toujours directement. */}
        <button
          onClick={onOpenActivity}
          className="flex items-center gap-3 rounded-card border border-line bg-surface px-4 py-3.5 text-left md:col-span-2 lg:hidden"
        >
          <Icon name="activity" size={17} stroke={1.7} className="shrink-0 text-accent" />
          <span className="text-sm leading-snug text-muted">
            Voir tout le fil d’activité — chaque check-in, jour par jour
          </span>
          <Icon name="chevronRight" size={16} stroke={1.8} className="ml-auto shrink-0 text-faint" />
        </button>
      </div>
    </div>
  );
}

function SummaryCard({
  value,
  label,
  icon,
  accent,
}: {
  value: number;
  label: string;
  icon: 'check' | 'sparkles' | 'flame';
  accent?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-2 py-3.5 text-center">
      <Icon
        name={icon}
        size={15}
        stroke={1.8}
        className={`mx-auto ${accent ? 'text-accent' : 'text-faint'}`}
      />
      <div
        className={`mt-1.5 font-mono text-2xl font-medium leading-none ${
          accent ? 'text-accent' : 'text-ink'
        }`}
      >
        {value}
      </div>
      <div className="mt-1 text-2xs text-muted">{label}</div>
    </div>
  );
}

/** Couleur d'une cellule du calendrier mensuel : accent global à opacité
 *  proportionnelle au ratio (agrégation multi-habitudes, aucune couleur
 *  d'habitude n'a de sens ici), neutre si `ratio` est `null` (rien de prévu),
 *  transparente hors-mois. Anneau distinct pour le jour courant. */
function monthCellStyle(day: MonthDayCell): CSSProperties {
  const today: CSSProperties = day.isToday ? { boxShadow: 'inset 0 0 0 1.5px var(--color-accent)' } : {};
  if (day.ratio === null) {
    return { ...today, background: day.inMonth ? 'var(--color-line)' : 'transparent' };
  }
  return { ...today, background: 'var(--color-accent)', opacity: 0.15 + (day.ratio / 100) * 0.85 };
}
