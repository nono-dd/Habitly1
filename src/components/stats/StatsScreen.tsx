import { regularity, firstCountedDays, fixedDayRatio, closedWeeklyRegularity, closedWeekdayRates } from '../../lib/regularity.ts';
import { useMemo, useState, type ReactNode } from 'react';
import { addMonths, format, startOfMonth, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Weekday } from '../../db/types.ts';
import { BarChart, Bar, Cell, XAxis, LabelList, ResponsiveContainer } from 'recharts';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { useAllLogs, groupLogDates } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import { habitCorrelations, CORRELATION_WINDOW_DAYS } from '../../lib/correlations.ts';
import { pauseOn } from '../../lib/pauses.ts';
import { isOver, scanStreaks, historicalResult } from '../../lib/streaks.ts';
import { buildMonthCalendar, type MonthDayCell } from '../../lib/heatmap.ts';
import { formatNumber, formatPct, plural } from '../../lib/tracking.ts';
import { WEEKDAYS_ORDERED, WEEKDAY_INITIALS, dayKey, quotaOf } from '../../lib/frequency.ts';
import { Icon } from '../ui/Icon.tsx';
import { Waiting } from '../ui/Waiting.tsx';
import { dayShade } from './shade.ts';
import { HabitTile, IconButton, PageHeader, ProgressBar, Segmented, clickableCard, pageWidth } from '../ui/kit.tsx';

/** Fenêtres d'analyse proposées (jours). */
const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];
const PERIOD_OPTIONS = PERIODS.map((p) => ({ value: p, label: `${p} j` }));

/** Écran Stats : vue d'ensemble sur période au choix, complétion par habitude
 *  (avec tendance), corrélations entre habitudes, heatmap mensuel, meilleurs/
 *  pires jours de la semaine, barres hebdomadaires. */
export function StatsScreen({ onOpenActivity, onOpenYear, onOpenBadges }: { onOpenActivity: () => void; onOpenYear: () => void; onOpenBadges?:()=>void }) {
  const habits = useAllHabits();
  const logs = useAllLogs();

  const ref = useToday();
  const [period, setPeriod] = useState<Period>(30);
  const [monthOffset, setMonthOffset] = useState(0);
  const monthRef = useMemo(() => addMonths(startOfMonth(ref), monthOffset), [ref, monthOffset]);

  // Regroupement partagé par toutes les agrégations ci-dessous : un seul
  // passage sur `logs`, pas un par carte.
  const byHabit = useMemo(() => (logs ? groupLogDates(logs) : undefined), [logs]);
  const firstDays = useMemo(() => habits && byHabit ? firstCountedDays(habits, byHabit) : undefined, [habits, byHabit]);

  const rates = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return habits.map(h=>regularity(h,byHabit.get(h.id),ref,period,firstDays?.get(h.id)));
  }, [habits, byHabit, ref, period, firstDays]);

  // Même calcul sur la fenêtre PRÉCÉDENTE : donne la tendance par habitude.
  const prevRates = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return habits.map(h=>regularity(h,byHabit.get(h.id),subDays(ref,period),period,firstDays?.get(h.id)));
  }, [habits, byHabit, ref, period, firstDays]);
  const prevPct = useMemo(() => new Map((prevRates ?? []).map(r => [r.habit.id, r.pct])), [prevRates]);

  const weekly = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return closedWeeklyRegularity(habits, byHabit, ref, 8, firstDays);
  }, [habits, byHabit, ref, firstDays]);

  const monthCalendar = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return buildMonthCalendar(monthRef, (date) => fixedDayRatio(habits, byHabit, date,ref,firstDays), ref);
  }, [habits, byHabit, monthRef, ref, firstDays]);

  const weekdayRates = useMemo(() => {
    if (!habits || !byHabit) return undefined;
    return closedWeekdayRates(habits, byHabit, ref, period, firstDays);
  }, [habits, byHabit, ref, period, firstDays]);

  const trend = useMemo(() => {
    if (!rates || !prevRates) return undefined;
    const windowTotal=(window: typeof rates)=>{
      let done=0,expected=0;
      for(const r of window){
        done+=r.done;expected+=r.expected;
      }
      return {done,expected,pct:expected?Math.round(done*100/expected):0};
    };
    const current=windowTotal(rates),previous=windowTotal(prevRates);
    return current.expected?{...current,deltaPct:previous.expected?current.pct-previous.pct:null}:null;
  }, [rates, prevRates]);

  // Changer de période ne change jamais le record historique.
  const bestStreak = useMemo(() => {
    if (!habits || !byHabit) return 0;
    let best = 0;
    for (const habit of habits) {
      const scan = scanStreaks(habit, Array.from(byHabit.get(habit.id)?.values() ?? []), ref);
      best = Math.max(best, scan.best);
    }
    return best;
  }, [habits, byHabit, ref]);

  /** Cartes résumé : jours parfaits, check-ins réussis, record de série. */
  const summary = useMemo(() => {
    if (!habits || !byHabit || !logs) return undefined;
    let perfectDays = 0;
    let checkins = 0;
    for (let i = 1; i <= period; i++) {
      const ratio = fixedDayRatio(habits, byHabit, subDays(ref, i),ref,firstDays);
      if (ratio === 100) perfectDays++;
    }
    // Check-ins réussis sur la période : jours complets, toutes habitudes.
    for (const habit of habits) {
      const byDate = byHabit.get(habit.id);
      if (!byDate) continue;
      for (let i = 0; i < period; i++) {
        if (historicalResult(habit, byDate.get(dayKey(subDays(ref, i)))) === true) checkins++;
      }
    }
    return { perfectDays, checkins, bestStreak };
  }, [habits, byHabit, logs, ref, period, firstDays, bestStreak]);

  // Corrélations : fenêtre fixe de 90 jours (plus l'échantillon est large,
  // moins le phi est du bruit), indépendante du sélecteur de période.
  const correlations = useMemo(() => {
    if (!habits || !byHabit || habits.length < 2) return undefined;
    return habitCorrelations(habits, byHabit, ref).slice(0, 3);
  }, [habits, byHabit, ref]);

  const { bestDay, worstDay } = useMemo(() => {
    // Sur sept jours, chaque jour de la semaine n'est passé qu'une fois : ce n'est pas une habitude.
    if (period === 7) return { bestDay: undefined, worstDay: undefined };
    const withData = weekdayRates?.filter((w) => w.sampleSize > 0) ?? [];
    if (withData.length === 0) return { bestDay: undefined, worstDay: undefined };
    const bestDay = withData.reduce((a, b) => (b.pct > a.pct ? b : a));
    const worstDay = withData.reduce((a, b) => (b.pct < a.pct ? b : a));
    // Tous à égalité (rien de coché, ou tout) : aucun jour n'est meilleur qu'un autre.
    return bestDay.pct > worstDay.pct ? { bestDay, worstDay } : { bestDay: undefined, worstDay: undefined };
  }, [weekdayRates, period]);

  const header = (
    <PageHeader title="Statistiques" subtitle="Progression">
      <Segmented label="Période de progression" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
    </PageHeader>
  );
  // D'un bloc : les cartes ne se remplissent pas une à une en poussant les suivantes.
  if (!rates || !monthCalendar || !weekdayRates) return <div>{header}<Waiting /></div>;

  return (
    <div>
      {header}
      {onOpenBadges&&<div className={pageWidth+' flex flex-wrap gap-3 pt-4'}><button className="min-h-12 rounded-chip bg-surface px-4 font-semibold text-action-link" onClick={onOpenBadges}>Réussites</button><button className="min-h-12 rounded-chip bg-surface px-4 font-semibold text-action-link" onClick={onOpenActivity}>Activité</button></div>}

      {/* Deux colonnes sur tablette, trois sur ordinateur : chaque carte garde la largeur pour laquelle elle
          est dessinée (un calendrier étiré sur 700 px aurait des cases énormes). */}
      <p className={pageWidth+' pt-4 text-sm text-muted'}>Régularité sur les {period} derniers jours terminés. Seules les semaines et les mois entiers comptent pour les quotas.{rates?.some(r=>r.unknown>0)&&' Certaines données historiques sont incomplètes et ont été exclues.'}</p>
      <div className={`${pageWidth} flex flex-col gap-3 pb-8 pt-5 md:grid md:grid-cols-2 md:gap-4 md:pt-6 xl:grid-cols-3`}>
        <div className="flex flex-col gap-3 md:col-span-full xl:mb-2 xl:flex-row xl:items-end xl:justify-between xl:gap-12">
        {trend && (
          <section>
            <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
              <span className="text-7xl font-extrabold leading-[0.85] tracking-tighter text-ink">
                {formatPct(trend.pct)}
              </span>
              {trend.deltaPct !== null && trend.deltaPct !== 0 && (
                <span className="text-base text-muted">
                  {plural(Math.abs(trend.deltaPct), 'point')} de {trend.deltaPct > 0 ? 'plus' : 'moins'} que les{' '}
                  {period} jours d’avant
                </span>
              )}
            </div>
            <p className="mt-3 text-base text-muted">
              Fait {formatNumber(trend.done)} fois sur {formatNumber(trend.expected)} prévues, toutes habitudes confondues.
            </p>
            {bestDay && (
              <p className="mt-1 text-base text-muted">
                Ta régularité est la plus élevée le <span className="font-semibold text-ink">{dayName(bestDay.weekday)}</span>
                {worstDay && worstDay.weekday !== bestDay.weekday && (
                  <>
                    , la plus faible le <span className="font-semibold text-ink">{dayName(worstDay.weekday)}</span>
                  </>
                )}
                .
              </p>
            )}
          </section>
        )}

        {summary && (
          <div className="my-2 flex gap-4 xl:my-0 xl:shrink-0 xl:gap-14">
            <Summary value={summary.checkins} label="Réalisations" />
            <Summary value={summary.perfectDays} label="Jours fixes réussis" />
            <Summary value={summary.bestStreak} label="Record série" />
          </div>
        )}
        </div>

        <Card title="Par habitude" hint={`Tenu sur prévu, comparé aux ${period} jours d’avant`}>
          {rates.length === 0 ? (
            <p className="text-sm text-muted">Aucune habitude.</p>
          ) : (
            <div className="flex flex-col gap-4 xl:gap-5">
              {rates.map((r) => {
                const prev = prevPct.get(r.habit.id);
                const delta = prev == null || r.pct === null ? 0 : r.pct - prev;
                return (
                  <div key={r.habit.id}>
                    <div className="mb-1.5 flex items-baseline gap-2 text-sm">
                      <span className="min-w-0 flex-1 font-semibold text-ink">{r.habit.name}</span>
                      <span className="min-w-11 shrink-0 text-right font-extrabold text-ink">
                        {r.pct === null ? <span className="font-medium text-muted">{r.unknown > 0 ? 'Données incomplètes' : isOver(ref, r.habit) ? 'Terminée' : pauseOn(r.habit, dayKey(ref)) ? 'En pause' : 'Non évaluée'}</span> : formatPct(r.pct)}
                      </span>
                    </div>
                    {r.pct !== null && <ProgressBar pct={r.pct} />}
                    {r.expected > 0 && (
                      <div className="mt-1.5 flex justify-between gap-3 text-sm text-muted">
                        <span>
                          {r.done} sur {r.expected}
                        </span>
                        {delta !== 0 && (
                          <span>
                            {plural(Math.abs(delta), 'point')} de {delta > 0 ? 'plus' : 'moins'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card
          title={monthCalendar.monthLabel}
          action={
            <div className="-mr-2 flex">
              <IconButton
                icon="chevronLeft"
                label="Mois précédent"
                onClick={() => setMonthOffset((o) => o - 1)}
              />
              <IconButton
                icon="chevronRight"
                label="Mois suivant"
                disabled={monthOffset >= 0}
                onClick={() => setMonthOffset((o) => Math.min(0, o + 1))}
              />
            </div>
          }
        >
          <div className="mx-auto flex max-w-[360px] flex-col gap-1 xl:max-w-[440px]">
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS_ORDERED.map((wd) => (
                <span key={wd} className="text-center text-xs text-muted">
                  {WEEKDAY_INITIALS[wd]}
                </span>
              ))}
            </div>
            {monthCalendar.weeks.filter((w) => w.days.some((d) => d.inMonth)).map((week) => (
              <div key={week.key} className="grid grid-cols-7 gap-1">
                {week.days.map((day) => (
                  <MonthCell key={day.key} day={day} />
                ))}
              </div>
            ))}
            <div className="mt-2 flex items-center justify-center gap-1 text-xs text-muted">
              <span className="mr-1">Rien de tenu</span>
              {[0, 25, 50, 75, 100].map((ratio) => (
                <span
                  key={ratio}
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-mark"
                  style={{ background: dayShade(ratio) }}
                />
              ))}
              <span className="ml-1">Tout tenu</span>
            </div>
          </div>
        </Card>

        {/* Sur ordinateur, les deux graphiques se partagent la troisième colonne. */}
        <div className="flex flex-col gap-3 md:col-span-full md:grid md:grid-cols-2 md:gap-4 xl:col-span-1 xl:grid-cols-1">
        <Card
          title="Par jour de la semaine"
          {...(habits?.some((h) => quotaOf(h.frequency))
            ? { hint: 'En %, seulement les habitudes à jours fixes' }
            : { hint: 'En % de ce qui était prévu' })}
        >
          {weekdayRates.every((w) => w.sampleSize === 0) ? (
            <p className="text-sm text-muted">Pas encore assez de données.</p>
          ) : (
            <PctBars data={weekdayRates} highlight={(w) => w.weekday === bestDay?.weekday} />
          )}
        </Card>

        <Card title="Semaine après semaine" hint="Semaines terminées, hors quotas mensuels">
          {weekly && <PctBars data={weekly} highlight={(_, i) => i === weekly.length - 1} />}
        </Card>
        </div>

        {correlations && (
          <Card
            title="Elles vont ensemble"
            hint={`Un lien observé sur ${CORRELATION_WINDOW_DAYS} jours, pas une cause`}
            className="md:col-span-full"
          >
            {correlations.length === 0 ? (
              <p className="text-sm text-muted">
                Pas encore de lien net entre tes habitudes. Reviens quand tu auras plus d’historique.
              </p>
            ) : (
              <ul className="flex flex-col gap-4 xl:grid xl:grid-cols-3 xl:gap-8">
                {correlations.map((c) => (
                  <li key={`${c.a.id}-${c.b.id}`} className="flex items-center gap-3">
                    <span className="flex shrink-0 gap-1">
                      <HabitTile habit={c.a} size={36} />
                      <HabitTile habit={c.b} size={36} />
                    </span>
                    <div className="text-sm leading-snug text-ink">
                    <p>
                      {c.phi > 0 ? (
                        <>
                          Quand tu fais « {c.a.name} », tu fais aussi « {c.b.name} » {c.pctWhenA} %{' '}
                          du temps (contre {c.pctWhenNotA} % sinon).
                        </>
                      ) : (
                        <>
                          Quand tu fais « {c.a.name} », « {c.b.name} » tombe à {c.pctWhenA} % de
                          réussite (contre {c.pctWhenNotA} % sinon).
                        </>
                      )}
                    </p>
                    <p className="mt-0.5 text-muted">Sur {c.sample} jours où les deux étaient prévues.</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        <button
          onClick={onOpenYear}
          className={`flex min-h-14 items-center justify-between gap-3 rounded-card bg-surface px-4 text-left text-base font-bold text-ink md:col-span-full sm:px-5 ${clickableCard}`}
        >
          Voir ton année {ref.getFullYear()}
          <Icon name="chevronRight" size={20} stroke={2} className="shrink-0 text-faint" />
        </button>

        {/* « Activité » a quitté la barre du bas, faute de place à 320 px (cf.
            layout/tabs.ts) : sur petit écran, on y entre d'ici. */}
        <button
          onClick={onOpenActivity}
          className="flex min-h-14 items-center justify-between gap-3 rounded-card bg-surface px-4 text-left text-base font-bold text-ink md:hidden"
        >
          Voir tout le fil d’activité
          <Icon name="chevronRight" size={20} stroke={2} className="shrink-0 text-faint" />
        </button>
      </div>
    </div>
  );
}

function Summary({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex-1">
      <div className="text-3xl font-extrabold leading-none tracking-tighter text-ink">{value}</div>
      <div className="mt-1 text-sm text-muted xl:whitespace-nowrap">{label}</div>
    </div>
  );
}

function Card({
  title,
  hint,
  action,
  className = '',
  children,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`rounded-card bg-surface p-4 sm:p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-ink">{title}</h2>
          {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Barres en pourcentage, une seule mise en avant à l'encre. */
function PctBars<T extends { label: string; pct: number | null }>({
  data,
  highlight,
}: {
  data: T[];
  highlight: (item: T, index: number) => boolean;
}) {
  return (
    <div className="h-[160px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 20, right: 0, bottom: 0, left: 0 }}>
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            interval={0}
            tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
          />
          <Bar dataKey="pct" radius={[5, 5, 5, 5]} maxBarSize={36} isAnimationActive={false}>
            <LabelList dataKey="pct" position="top" fill="var(--color-ink)" fontSize={12} fontWeight={600} />
            {data.map((d, i) => (
              <Cell key={d.label} fill={highlight(d, i) ? 'var(--color-ink)' : 'var(--color-control)'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Une journée du calendrier : l'encre fonce avec la part d'habitudes tenues
 *  (toutes habitudes mêlées, aucune couleur d'habitude n'aurait de sens ici). */
function MonthCell({ day }: { day: MonthDayCell }) {
  if (!day.inMonth) return <span className="aspect-square" />;
  const ratio = day.ratio ?? 0;
  return (
    <span
      title={day.ratio === null ? undefined : `${day.date.getDate()} : ${formatPct(day.ratio)}`}
      className={`flex aspect-square items-center justify-center rounded-cell text-xs font-medium ${
        ratio >= 50 ? 'text-frame' : 'text-ink'
      } ${day.isToday ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''}`}
      style={{ background: dayShade(ratio) }}
    >
      {day.date.getDate()}
    </span>
  );
}

/** « lundi », « mardi »… (le 4 janvier 1970 était un dimanche). */
const dayName = (weekday: Weekday) => format(new Date(1970, 0, 4 + weekday), 'EEEE', { locale: fr });

