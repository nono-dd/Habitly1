import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import { LineChart, Line, XAxis, YAxis, ReferenceLine, ResponsiveContainer, CartesianGrid } from 'recharts';
import type { Goal, GoalPriority, GoalStatus, Milestone, Habit, HabitLog, Measurement } from '../../db/types.ts';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { useLogsOfHabit } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import {
  useMilestonesForGoal,
  addMilestone,
  toggleMilestone,
  reorderMilestone,
  deleteMilestone,
  restoreMilestone,
} from '../../hooks/useMilestones.ts';
import { useMeasurementsForGoal } from '../../hooks/useMeasurements.ts';
import { changeGoalStatus } from '../../hooks/goalStatus.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { useUndoDelete } from '../../hooks/useNotice.ts';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { useReviewsForGoal } from '../../hooks/useGoalReviews.ts';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { useGoal, deleteGoal } from '../../hooks/useGoals.ts';
import {
  describeForecast,
  goalFacts,
  goalForecast,
  goalProgress,
  goalReadings,
  feedFactor,
  linkedHabitId,
  daysRemaining,
  nextMilestone,
  qualitativeWeeklySeries,
  sortMeasurements,
} from '../../lib/goals.ts';
import { describeRecord, getCurrentStreak, recentRecord, streakUnit } from '../../lib/streaks.ts';
import { formatNumber, formatPct, plural, unitFor } from '../../lib/tracking.ts';
import { unitName } from '../../constants/measures.ts';
import { HABIT_NAME_MAX_LENGTH } from '../../lib/validation.ts';
import { Icon } from '../ui/Icon.tsx';
import {
  BackHeader,
  Field,
  HabitTile,
  IconButton,
  ProgressBar,
  inputClass,
  pageWidth,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';
import { GoalReviewSheet } from './GoalReviewSheet.tsx';
import { MeasurementSection } from './MeasurementSection.tsx';

interface GoalDetailScreenProps {
  goal: Goal;
  /** Écran d'où l'on vient, pour le fil d'Ariane. */
  parent?: string;
  onBack: () => void;
  onEdit: (goal: Goal) => void;
  /** Ouvre l'habitude liée, avec son historique déjà lu. */
  onOpenHabit?: (habit: Habit, logs: HabitLog[]) => void;
}

const PRIORITY_LABEL: Record<GoalPriority, string> = { low: 'basse', medium: 'moyenne', high: 'haute' };
const STATUS_LABEL: Record<GoalStatus, string> = { active: 'Actif', completed: 'Terminé', abandoned: 'Abandonné' };

const longDate = (day: string) => format(parseISO(day), 'do MMMM yyyy', { locale: fr });

/** Fiche + tableau de bord fusionnés (périmètre v1). */
export function GoalDetailScreen({ goal: goalProp, parent = 'Objectifs', onBack, onEdit, onOpenHabit }: GoalDetailScreenProps) {
  // Relit depuis Dexie (réactif) plutôt que de se fier au prop : une révision
  // (cf. GoalReviewSheet) peut changer targetDate sans passer par le formulaire
  // d'édition qui, seul, mettrait à jour l'état optimiste porté par App.tsx.
  const goal = useGoal(goalProp.id) ?? goalProp;
  const today = useToday();
  const habits = useAllHabits();
  const milestones = useMilestonesForGoal(goal.id);
  const measurements = useMeasurementsForGoal(goal.id);
  const reviews = useReviewsForGoal(goal.id);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirmDelete,setConfirmDelete]=useState(false);

  const tracking = goal.tracking;
  const habitId = linkedHabitId(goal);
  const known = habitId ? habits?.find((h) => h.id === habitId) : undefined;
  // Archivée, une habitude n'a plus de régularité à juger ; ses quantités, elles, restent.
  const linkedHabit = known;
  /* Seule l'habitude liée est tracée ici : la lire par son index plutôt que de
     relire tout l'historique de toutes les habitudes pour n'en garder qu'une. */
  const habitLogs = useLogsOfHabit(habitId) ?? [];
  // Sans l'habitude, on ne sait pas encore dans quelle unité lire son historique.
  const loading = habitId !== undefined && habits === undefined;

  const context = {
    milestones: milestones ?? [],
    measurements: measurements ?? [],
    habit: linkedHabit,
    habitLogs: loading ? [] : habitLogs,
    today,
  };
  const readings = goalReadings(goal, context);
  const pct = goalProgress(goal, context);
  const facts = goalFacts(goal, context);
  const forecast =
    goal.status === 'active' && tracking.type === 'QUANTITATIVE'
      ? goalForecast(tracking, readings, today)
      : null;
  const remaining = daysRemaining(goal, today);
  const overdue = remaining < 0 && goal.status === 'active';
  const days = Math.abs(remaining) < 2 ? 'Jour' : 'Jours';

  const changeStatus = (status: GoalStatus) => changeGoalStatus(goal, status);

  const streak = linkedHabit ? getCurrentStreak(linkedHabit, habitLogs, today) : 0;
  const record = linkedHabit && streak === 0 ? recentRecord(linkedHabit, habitLogs, today) : null;
  const upcoming = goal.tracking.type === 'MILESTONES' ? nextMilestone(milestones ?? []) : undefined;

  return (
    <div>
      <BackHeader title="Objectif" parent={parent} onBack={onBack} asHeading={false}>
        <IconButton icon="pen" label="Modifier" labelled className="text-muted hover:text-ink md:bg-surface-2 md:text-ink" onClick={() => onEdit(goal)} />
      </BackHeader>

      {/* Ordinateur : le résumé et ses actions restent à gauche, le suivi se
          déroule à droite. Au téléphone, l'ordre du code. */}
      <div
        className={`${pageWidth} flex flex-col gap-3 pb-8 pt-2 md:gap-4 md:pt-6 xl:grid xl:grid-cols-[360px_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:items-start xl:gap-x-6 2xl:grid-cols-[420px_minmax(0,1fr)]`}
      >
        <section className="mb-3 md:mb-0 md:rounded-card md:bg-surface md:p-6">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-ink">{goal.title}</h1>
          <div className="mt-1 flex flex-wrap gap-x-3 text-base text-muted">
            <span>{STATUS_LABEL[goal.status]}</span>
            {goal.priority !== 'medium' && <span>Priorité {PRIORITY_LABEL[goal.priority]}</span>}
          </div>
          {goal.description && <p className="mt-3 text-base text-ink">{goal.description}</p>}

          <div className="mt-6 flex items-end justify-between gap-4">
            <div>
              <div className="text-7xl font-extrabold leading-[0.85] tracking-tighter text-ink">{tracking.type==='QUALITATIVE'&&!facts?'—':formatPct(pct)}</div>
              {/* Lié à une habitude, c'est ce qui a été tenu jusqu'ici, pas un chemin parcouru. */}
              <div className="mt-2 text-sm text-muted">
                {tracking.type === 'QUALITATIVE' ? 'Tenu jusqu’ici' : 'Progression'}
              </div>
            </div>
            {goal.status === 'active' ? (
              <div className="text-right">
                <div
                  className={`text-3xl font-extrabold leading-none tracking-tighter ${
                    overdue ? 'text-danger' : 'text-ink'
                  }`}
                >
                  {Math.abs(remaining)}
                </div>
                <div className="mt-1 text-sm text-muted">
                  {overdue ? `${days} de retard` : days === 'Jour' ? 'Jour restant' : 'Jours restants'}
                </div>
              </div>
            ) : (
              // Terminé ou abandonné : plus rien ne court, seule la date reste vraie.
              <div className="text-right text-sm text-muted">
                Échéance
                <div className="text-base font-semibold text-ink">{longDate(goal.targetDate)}</div>
              </div>
            )}
          </div>
          <div className="mt-4">
            {tracking.type==='QUALITATIVE'&&!facts?<p className="text-sm text-muted">Progression non disponible</p>:<ProgressBar pct={pct} />}
          </div>
          <div className="mt-3 flex flex-col gap-1 text-base text-muted">
            {goal.sourceRemoved&&<p>Une habitude liée a été supprimée. Seules les données restantes sont comptées.</p>}
            {goal.status==='completed'&&goal.sourceRemoved&&pct<100&&<p className="font-semibold">Réussite historique non vérifiable.</p>}
            {facts && <p className="font-semibold text-ink">{facts}</p>}
            {upcoming && (
              <p>
                Prochaine étape : <span className="font-semibold text-ink">{upcoming.title}</span>
              </p>
            )}
            {goal.status === 'active' && <p>Échéance : {longDate(goal.targetDate)}</p>}
            {/* La date promise et celle que les relevés laissent prévoir sont deux choses. */}
            {forecast && <p>{habitId ? 'À ce rythme' : 'Au rythme de tes relevés'} : {describeForecast(forecast)}</p>}
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-3 md:gap-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
        {goal.tracking.type === 'QUANTITATIVE' && (
          <QuantitativeChart tracking={goal.tracking} measurements={readings} />
        )}
        {linkedHabit && tracking.type === 'QUALITATIVE' && <QualitativeChart goal={goal} habit={linkedHabit} logs={habitLogs} today={today} />}

        {goal.tracking.type === 'MILESTONES' && <MilestonesSection goalId={goal.id} milestones={milestones ?? []} />}

        {habitId && (
          <div className="rounded-card bg-surface p-4">
            <h2 className={cardTitle}>Habitude liée</h2>
            {linkedHabit ? (
              <button
                onClick={() => onOpenHabit?.(linkedHabit, habitLogs)}
                className="mt-2 flex min-h-14 w-full items-center gap-3 text-left hover:opacity-80"
              >
                <HabitTile habit={linkedHabit} />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-ink">{linkedHabit.name}</span>
                  <span className="mt-0.5 block text-sm text-muted">
                    {streak > 0
                      ? `Série actuelle : ${streak} ${streakUnit(linkedHabit, streak)}`
                      : record
                        ? describeRecord(linkedHabit, record)
                        : 'Pas encore de série'}
                  </span>
                </span>
                <Icon name="chevronRight" size={20} stroke={2} className="shrink-0 text-faint" />
              </button>
            ) : (
              <p className="mt-2 text-sm text-muted">
                {known ? 'Habitude indisponible (archivée).' : habits ? 'Habitude supprimée.' : ''}
              </p>
            )}
            {tracking.type === 'QUANTITATIVE' && linkedHabit && (
              <p className="mt-2 text-sm text-muted">
                {feedFactor(linkedHabit, tracking.unit) === null
                  ? `Elle ne se compte plus en ${unitName(tracking.unit)} : ses quantités ne s’ajoutent plus ici.`
                  : 'Chaque quantité notée s’ajoute ici toute seule.'}
              </p>
            )}
          </div>
        )}

        {goal.tracking.type === 'QUANTITATIVE' && (
          <MeasurementSection
            fed={habitId !== undefined}
            goalId={goal.id}
            unit={goal.tracking.unit}
            measurements={measurements ?? []}
          />
        )}

        <div className="rounded-card bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className={cardTitle}>Révisions</h2>
            <button onClick={() => setReviewOpen(true)} className="min-h-11 rounded-chip bg-surface-2 px-4 text-sm font-semibold text-ink">
              Faire le point
            </button>
          </div>
          {!reviews || reviews.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Aucune révision pour l’instant.</p>
          ) : (
            <div className="mt-3 flex flex-col gap-3">
              {reviews.map((r, i) => (
                <div key={r.id} className={i > 0 ? 'border-t border-line pt-3' : ''}>
                  <div className="text-sm text-muted">
                    {format(new Date(r.date), "d MMM yyyy 'à' HH:mm", { locale: fr })}
                  </div>
                  <p className="mt-0.5 text-base text-ink">{r.note}</p>
                  {r.newTargetDate && (
                    <div className="mt-1 text-sm font-semibold text-ink">Nouvelle échéance : {longDate(r.newTargetDate)}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        </div>

        {goal.status === 'active' ? (
          <div className="flex gap-2">
            <button
              onClick={() => void changeStatus('completed')}
              className={`${primaryButton} flex-1 whitespace-nowrap !px-3`}
            >
              Marquer terminé
            </button>
            <button
              onClick={() => void changeStatus('abandoned')}
              className={`${secondaryButton} flex-1 whitespace-nowrap !px-3`}
            >
              Abandonner
            </button>
          </div>
        ) : (
          <button onClick={() => void changeStatus('active')} className={secondaryButton}>
            Rouvrir l’objectif
          </button>
        )}
      </div>

      <div className={pageWidth+' pb-8'}>
        <button className="min-h-12 text-danger font-semibold" onClick={()=>setConfirmDelete(true)}>Supprimer définitivement l’objectif</button>
      </div>
      {confirmDelete&&<ConfirmDialog title="Supprimer cet objectif ?" message="Ses étapes, relevés et révisions seront effacés. Les habitudes, tâches et leurs historiques seront conservés. Une ancienne sauvegarde peut encore contenir cet objectif."
        destructive confirmLabel="Supprimer" onCancel={()=>setConfirmDelete(false)} onConfirm={async()=>{await deleteGoal(goal.id);onBack();}}/>}
      {reviewOpen && (
        <GoalReviewSheet
          goalId={goal.id}
          startDate={goal.startDate}
          currentTargetDate={goal.targetDate}
          state={tracking.type==='QUALITATIVE'&&!facts?'Progression non disponible':`${formatPct(pct)}${facts ? ` : ${facts}` : ''}`}
          remaining={
            overdue
              ? `en retard de ${plural(-remaining, 'jour')}`
              : `${plural(remaining, 'jour')} ${remaining < 2 ? 'restant' : 'restants'}`
          }
          lastReview={reviews?.[0]}
          onClose={() => setReviewOpen(false)}
        />
      )}
    </div>
  );
}

const cardTitle = 'text-lg font-extrabold tracking-tight text-ink';
/** Graduations : lisibles dans les deux thèmes, aux couleurs du système. */
const tick = { fill: 'var(--color-muted)', fontSize: 12 };
const chartMargin = { top: 8, right: 8, bottom: 0, left: 0 };

function QuantitativeChart({
  tracking,
  measurements,
}: {
  tracking: Extract<Goal['tracking'], { type: 'QUANTITATIVE' }>;
  measurements: Measurement[];
}) {
  // Placés dans le temps, pas à intervalles égaux : deux mois sans relevé doivent se voir.
  const data = sortMeasurements(measurements).map((m) => ({ time: parseISO(m.date).getTime(), value: m.value }));
  return (
    <div className="rounded-card bg-surface px-4 py-5">
      <h2 className={`${cardTitle} mb-3`}>Évolution</h2>
      {/* Le conteneur dimensionné reste toujours monté (même vide) : si on ne le
          monte qu'au moment où `data` devient non vide, ResponsiveContainer mesure
          sa taille dans le même tick que l'apparition de son parent et se fige à
          0×0 (ResizeObserver rate la première mesure). */}
      <div className="flex h-[160px] items-center justify-center md:h-[260px] xl:h-[300px]">
        {data.length === 0 ? (
          <p className="text-sm text-muted">Aucun relevé pour l’instant.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {/* La cible est souvent tout en haut, et son nom s'écrit au-dessus de sa ligne. */}
            <LineChart data={data} margin={{ ...chartMargin, top: 22 }}>
              <CartesianGrid stroke="var(--color-line)" vertical={false} />
              <XAxis
                dataKey="time"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                ticks={[...new Set(data.map((d) => d.time))]}
                minTickGap={16}
                tickMargin={8}
                tickFormatter={(time: number) => format(time, 'd MMM', { locale: fr })}
                tick={tick}
                axisLine={false}
                tickLine={false}
              />
              {/* Échelle resserrée sur les relevés et la cible : partant de zéro, 80 → 75 kg serait plat. */}
              <YAxis
                domain={['auto', 'auto']}
                tickFormatter={formatNumber}
                tick={tick}
                axisLine={false}
                tickLine={false}
                width="auto"
              />
              <ReferenceLine
                y={tracking.targetValue}
                ifOverflow="extendDomain"
                stroke="var(--color-control)"
                strokeDasharray="4 4"
                label={{
                  value: `Cible ${formatNumber(tracking.targetValue)} ${unitFor(tracking.targetValue, tracking.unit)}`,
                  position: 'insideBottomLeft',
                  ...tick,
                }}
              />
              <Line isAnimationActive={false} type="monotone" dataKey="value" stroke="var(--color-ink)" strokeWidth={3} dot={data.length > 40 ? false : { r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function QualitativeChart({
  goal,
  habit,
  logs,
  today,
}: {
  goal: Goal;
  habit: Habit;
  logs: HabitLog[];
  today: Date;
}) {
  const points = qualitativeWeeklySeries(goal, habit, logs, today);
  return (
    <div className="rounded-card bg-surface px-4 py-5">
      <h2 className={`${cardTitle} mb-3`}>Évolution hebdomadaire</h2>
      <div className="flex h-[160px] items-center justify-center md:h-[260px] xl:h-[300px]">
        {points.length === 0 ? (
          <p className="text-sm text-muted">Pas encore de données sur cette période.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={chartMargin}>
              <CartesianGrid stroke="var(--color-line)" vertical={false} />
              <XAxis
                dataKey="weekStart"
                tickFormatter={(d: string) => format(parseISO(d), 'd MMM', { locale: fr })}
                tick={tick}
                axisLine={false}
                tickLine={false}
              />
              <YAxis domain={[0, 100]} tickFormatter={formatPct} tick={tick} axisLine={false} tickLine={false} width="auto" />
              <Line isAnimationActive={false} type="monotone" dataKey="pct" connectNulls stroke={habit.color} strokeWidth={3} dot={{ r: 3, fill: habit.color }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function MilestonesSection({ goalId, milestones }: { goalId: string; milestones: Milestone[] }) {
  const [title, setTitle] = useState('');
  const form = useFormCheck({ 'nouvelle-etape': !title.trim() && 'Écris l’étape à ajouter.' });
  useUnsavedGuard(title.trim() !== '');
  const remove = useUndoDelete(deleteMilestone, restoreMilestone, (n) =>
    n > 1 ? `${n} étapes supprimées.` : 'Étape supprimée.',
  );

  async function handleAdd() {
    await addMilestone(goalId, title.trim());
    setTitle('');
  }

  return (
    <div className="rounded-card bg-surface p-4">
      <h2 className={`${cardTitle} mb-3`}>Étapes</h2>
      {milestones.length === 0 ? (
        <p className="mb-3 text-sm text-muted">Aucune étape pour l’instant.</p>
      ) : (
        <div className="mb-3 flex flex-col gap-2">
          {milestones.map((m, i) => (
            <div key={m.id} className="flex items-center gap-1 rounded-chip bg-surface-2 py-1 pl-1 pr-1">
              <button
                onClick={() => void toggleMilestone(m.id)}
                aria-pressed={m.done}
                aria-label={`${m.done ? 'Marquer non fait' : 'Marquer fait'} : ${m.title}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center"
              >
                {m.done ? (
                  <span className="flex h-7 w-7 items-center justify-center rounded-inner bg-brand-green text-brand-night">
                    <Icon name="check" size={16} stroke={3} />
                  </span>
                ) : (
                  <span className="block h-7 w-7 rounded-inner border-2 border-control bg-surface" />
                )}
              </button>
              <span className={`min-w-0 flex-1 text-base ${m.done ? 'text-muted line-through' : 'text-ink'}`}>
                {m.title}
              </span>
              <div className="flex shrink-0 items-center">
                <button
                  onClick={() => void reorderMilestone(m.id, 'up')}
                  disabled={i === 0}
                  aria-label="Monter"
                  className="flex h-10 w-8 items-center justify-center text-muted hover:text-ink disabled:opacity-30"
                >
                  <Icon name="chevronUp" size={18} />
                </button>
                <button
                  onClick={() => void reorderMilestone(m.id, 'down')}
                  disabled={i === milestones.length - 1}
                  aria-label="Descendre"
                  className="flex h-10 w-8 items-center justify-center text-muted hover:text-ink disabled:opacity-30"
                >
                  <Icon name="chevronDown" size={18} />
                </button>
                <button
                  onClick={() => void remove(m.id)}
                  aria-label="Supprimer"
                  className="flex h-10 w-8 items-center justify-center text-muted hover:text-ink"
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(handleAdd);
        }}
      >
        <Field label="Nouvelle étape" htmlFor="nouvelle-etape" error={form.error('nouvelle-etape')}>
          <div className="flex gap-2">
            <input
              {...form.field('nouvelle-etape')}
              value={title}
              maxLength={HABIT_NAME_MAX_LENGTH}
              onChange={(e) => setTitle(e.target.value)}
              className={`${inputClass} flex-1`}
            />
            <button type="submit" className={`${primaryButton} shrink-0`}>
              Ajouter
            </button>
          </div>
        </Field>
      </form>
    </div>
  );
}
