import { useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import { LineChart, Line, XAxis, YAxis, ReferenceLine, ResponsiveContainer, CartesianGrid } from 'recharts';
import type { Goal, GoalPriority, GoalStatus, Milestone, Habit, HabitLog } from '../../db/types.ts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { useLogsOfHabit } from '../../hooks/useHabitLogs.ts';
import { useToday } from '../../hooks/useToday.ts';
import {
  useMilestonesForGoal,
  addMilestone,
  toggleMilestone,
  reorderMilestone,
  deleteMilestone,
} from '../../hooks/useMilestones.ts';
import { useMeasurementsForGoal, addMeasurement } from '../../hooks/useMeasurements.ts';
import { useReviewsForGoal } from '../../hooks/useGoalReviews.ts';
import { useGoal, setGoalStatus } from '../../hooks/useGoals.ts';
import { goalProgress, daysRemaining, nextMilestone, qualitativeWeeklySeries } from '../../lib/goals.ts';
import { getCurrentStreak } from '../../lib/streaks.ts';
import { MAX_QUANTITY_VALUE } from '../../lib/validation.ts';
import { Icon } from '../ui/Icon.tsx';
import {
  BackHeader,
  HabitTile,
  IconButton,
  ProgressBar,
  inputClass,
  pageWidth,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';
import { GoalReviewSheet } from './GoalReviewSheet.tsx';

interface GoalDetailScreenProps {
  goal: Goal;
  onBack: () => void;
  onEdit: (goal: Goal) => void;
}

const PRIORITY_LABEL: Record<GoalPriority, string> = { low: 'basse', medium: 'moyenne', high: 'haute' };
const STATUS_LABEL: Record<GoalStatus, string> = { active: 'Actif', completed: 'Terminé', abandoned: 'Abandonné' };

/** Fiche + tableau de bord fusionnés (périmètre v1). */
export function GoalDetailScreen({ goal: goalProp, onBack, onEdit }: GoalDetailScreenProps) {
  // Relit depuis Dexie (réactif) plutôt que de se fier au prop : une révision
  // (cf. GoalReviewSheet) peut changer targetDate sans passer par le formulaire
  // d'édition qui, seul, mettrait à jour l'état optimiste porté par App.tsx.
  const goal = useGoal(goalProp.id) ?? goalProp;
  const today = useToday();
  const habits = useActiveHabits();
  const milestones = useMilestonesForGoal(goal.id);
  const measurements = useMeasurementsForGoal(goal.id);
  const reviews = useReviewsForGoal(goal.id);
  const [reviewOpen, setReviewOpen] = useState(false);

  const tracking = goal.tracking;
  const linkedHabit = tracking.type === 'QUALITATIVE' ? habits?.find((h) => h.id === tracking.habitId) : undefined;
  /* Seule l'habitude liée est tracée ici : la lire par son index plutôt que de
     relire tout l'historique de toutes les habitudes pour n'en garder qu'une. */
  const habitLogs = useLogsOfHabit(tracking.type === 'QUALITATIVE' ? tracking.habitId : undefined) ?? [];

  const pct = goalProgress(goal, {
    milestones: milestones ?? [],
    measurements: measurements ?? [],
    habit: linkedHabit,
    habitLogs,
    today,
  });
  const remaining = daysRemaining(goal, today);
  const overdue = remaining < 0 && goal.status === 'active';
  const upcoming = goal.tracking.type === 'MILESTONES' ? nextMilestone(milestones ?? []) : undefined;

  return (
    <div>
      <BackHeader title="Objectif" parent="Objectifs" onBack={onBack}>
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
            <span>Priorité {PRIORITY_LABEL[goal.priority]}</span>
          </div>
          {goal.description && <p className="mt-3 text-base text-ink">{goal.description}</p>}

          <div className="mt-6 flex items-end justify-between gap-4">
            <div>
              <div className="text-7xl font-extrabold leading-[0.85] tracking-tighter text-ink">{pct}%</div>
              <div className="mt-2 text-sm text-muted">Progression</div>
            </div>
            <div className="text-right">
              <div
                className={`text-3xl font-extrabold leading-none tracking-tighter ${
                  overdue ? 'text-danger' : 'text-ink'
                }`}
              >
                {Math.abs(remaining)}
              </div>
              <div className="mt-1 text-sm text-muted">{overdue ? 'Jours de retard' : 'Jours restants'}</div>
            </div>
          </div>
          <div className="mt-4">
            <ProgressBar pct={pct} {...(linkedHabit ? { color: linkedHabit.color } : {})} />
          </div>
          {upcoming && (
            <p className="mt-3 text-base text-muted">
              Prochaine étape : <span className="font-semibold text-ink">{upcoming.title}</span>
            </p>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-3 md:gap-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
        {goal.tracking.type === 'QUANTITATIVE' && (
          <QuantitativeChart tracking={goal.tracking} measurements={measurements ?? []} />
        )}
        {linkedHabit && <QualitativeChart goal={goal} habit={linkedHabit} logs={habitLogs} today={today} />}

        {goal.tracking.type === 'MILESTONES' && <MilestonesSection goalId={goal.id} milestones={milestones ?? []} />}

        {goal.tracking.type === 'QUANTITATIVE' && (
          <MeasurementSection goalId={goal.id} unit={goal.tracking.unit} />
        )}

        {goal.tracking.type === 'QUALITATIVE' && (
          <div className="rounded-card bg-surface p-4">
            <h2 className={cardTitle}>Habitude liée</h2>
            {linkedHabit ? (
              <div className="mt-3 flex items-center gap-3">
                <HabitTile habit={linkedHabit} />
                <div className="min-w-0">
                  <div className="text-base font-semibold text-ink">{linkedHabit.name}</div>
                  <div className="mt-0.5 text-sm text-muted">
                    Série actuelle : {getCurrentStreak(linkedHabit, habitLogs, today)} j
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted">Habitude indisponible (archivée).</p>
            )}
          </div>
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
                    <div className="mt-1 text-sm font-semibold text-ink">Nouvelle date cible : {r.newTargetDate}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        </div>

        {goal.status === 'active' && (
          <div className="flex gap-2">
            <button
              onClick={() => void setGoalStatus(goal.id, 'completed')}
              className={`${primaryButton} flex-1`}
            >
              Marquer terminé
            </button>
            <button
              onClick={() => void setGoalStatus(goal.id, 'abandoned')}
              className={`${secondaryButton} flex-1`}
            >
              Abandonner
            </button>
          </div>
        )}
      </div>

      {reviewOpen && (
        <GoalReviewSheet goalId={goal.id} currentTargetDate={goal.targetDate} onClose={() => setReviewOpen(false)} />
      )}
    </div>
  );
}

const cardTitle = 'text-lg font-extrabold tracking-tight text-ink';
/** Graduations : lisibles dans les deux thèmes, aux couleurs du système. */
const tick = { fill: 'var(--color-muted)', fontSize: 12 };

function QuantitativeChart({
  tracking,
  measurements,
}: {
  tracking: Extract<Goal['tracking'], { type: 'QUANTITATIVE' }>;
  measurements: { date: string; value: number }[];
}) {
  const data = [...measurements].sort((a, b) => (a.date < b.date ? -1 : 1));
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
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="var(--color-line)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => format(new Date(d), 'd MMM', { locale: fr })}
                tick={tick}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={tick} axisLine={false} tickLine={false} width={36} />
              <ReferenceLine y={tracking.targetValue} stroke="var(--color-control)" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="value" stroke="var(--color-ink)" strokeWidth={3} dot={{ r: 3 }} />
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
            <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="var(--color-line)" vertical={false} />
              <XAxis
                dataKey="weekStart"
                tickFormatter={(d: string) => format(new Date(d), 'd MMM', { locale: fr })}
                tick={tick}
                axisLine={false}
                tickLine={false}
              />
              <YAxis domain={[0, 100]} tick={tick} axisLine={false} tickLine={false} width={36} />
              <Line type="monotone" dataKey="pct" stroke={habit.color} strokeWidth={3} dot={{ r: 3, fill: habit.color }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function MilestonesSection({ goalId, milestones }: { goalId: string; milestones: Milestone[] }) {
  const [title, setTitle] = useState('');

  async function handleAdd() {
    if (!title.trim()) return;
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
                  <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-ink text-frame">
                    <Icon name="check" size={16} stroke={3} />
                  </span>
                ) : (
                  <span className="block h-7 w-7 rounded-[8px] border-2 border-control bg-surface" />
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
                  onClick={() => void deleteMilestone(m.id)}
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
      <div className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nouvelle étape"
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleAdd();
          }}
          className={`${inputClass} flex-1`}
        />
        <button
          onClick={() => void handleAdd()}
          disabled={!title.trim()}
          className={`${primaryButton} shrink-0`}
        >
          Ajouter
        </button>
      </div>
    </div>
  );
}

function MeasurementSection({ goalId, unit }: { goalId: string; unit: string }) {
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const valueNum = Number(value.replace(',', '.'));
  // Contrairement à `parseQuantity` : 0 et le négatif sont légitimes ici (poids,
  // solde d'une dette…), cf. GoalForm — on ne borne que la magnitude, pas le signe.
  const valid = Number.isFinite(valueNum) && Math.abs(valueNum) <= MAX_QUANTITY_VALUE;

  async function handleAdd() {
    if (!valid) return;
    await addMeasurement(goalId, new Date(), valueNum, note.trim() || undefined);
    setValue('');
    setNote('');
  }

  return (
    <div className="rounded-card bg-surface p-4">
      <h2 className={`${cardTitle} mb-3`}>Ajouter un relevé</h2>
      <div className="flex gap-2">
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={`Valeur (${unit})`}
          className={`${inputClass} flex-1`}
        />
        <button
          onClick={() => void handleAdd()}
          disabled={!valid}
          className={`${primaryButton} shrink-0`}
        >
          Ajouter
        </button>
      </div>
      {value.trim() !== '' && !valid && (
        <p className="mt-2 text-sm text-danger">
          Valeur entre -{MAX_QUANTITY_VALUE.toLocaleString('fr-FR')} et{' '}
          {MAX_QUANTITY_VALUE.toLocaleString('fr-FR')}.
        </p>
      )}
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note (optionnel)"
        className={`${inputClass} mt-2.5`}
      />
    </div>
  );
}
