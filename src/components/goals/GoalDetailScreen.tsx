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
import { tint } from '../../lib/color.ts';
import { Icon } from '../ui/Icon.tsx';
import { GoalReviewSheet } from './GoalReviewSheet.tsx';

interface GoalDetailScreenProps {
  goal: Goal;
  onBack: () => void;
  onEdit: (goal: Goal) => void;
}

const PRIORITY_LABEL: Record<GoalPriority, string> = { low: 'Basse', medium: 'Moyenne', high: 'Haute' };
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
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line-soft bg-frame/85 px-3.5 py-4 backdrop-blur-xl">
        <button
          onClick={onBack}
          aria-label="Retour"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="chevronLeft" size={22} stroke={1.8} />
        </button>
        <div className="truncate text-[15px] font-medium text-ink">{goal.title}</div>
        <button
          onClick={() => onEdit(goal)}
          aria-label="Modifier"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="pen" size={18} stroke={1.7} />
        </button>
      </header>

      <div className="flex flex-col gap-[18px] px-5 pb-8 pt-[22px]">
        <div className="rounded-[18px] border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">
              {PRIORITY_LABEL[goal.priority]}
            </span>
            <span className="text-xs text-muted">{STATUS_LABEL[goal.status]}</span>
          </div>
          {goal.description && <p className="mt-2.5 text-sm text-muted">{goal.description}</p>}

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <StatCard value={`${pct}%`} label="Progression" accent />
            <StatCard
              value={String(Math.abs(remaining))}
              label={overdue ? 'Jours de retard' : 'Jours restants'}
              danger={overdue}
            />
            <StatCard value={upcoming ? upcoming.title : '—'} label="Prochain jalon" />
          </div>
        </div>

        {goal.tracking.type === 'MILESTONES' ? (
          <div className="rounded-[18px] border border-line bg-surface p-4">
            <div className="mb-2 text-sm font-semibold text-ink">Progression</div>
            <div className="h-2.5 overflow-hidden rounded-full bg-[#23262E]">
              <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
          </div>
        ) : goal.tracking.type === 'QUANTITATIVE' ? (
          <QuantitativeChart tracking={goal.tracking} measurements={measurements ?? []} />
        ) : (
          linkedHabit && <QualitativeChart goal={goal} habit={linkedHabit} logs={habitLogs} today={today} />
        )}

        {goal.tracking.type === 'MILESTONES' && <MilestonesSection goalId={goal.id} milestones={milestones ?? []} />}

        {goal.tracking.type === 'QUANTITATIVE' && (
          <MeasurementSection goalId={goal.id} unit={goal.tracking.unit} />
        )}

        {goal.tracking.type === 'QUALITATIVE' && (
          <div className="rounded-[18px] border border-line bg-surface p-4">
            <div className="text-sm font-semibold text-ink">Habitude liée</div>
            {linkedHabit ? (
              <div className="mt-3 flex items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: tint(linkedHabit.color), color: linkedHabit.color }}
                >
                  <Icon name={linkedHabit.icon} size={20} />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-ink">{linkedHabit.name}</div>
                  <div className="mt-0.5 text-xs text-faint">
                    Série actuelle : {getCurrentStreak(linkedHabit, habitLogs, today)} j
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-faint">Habitude indisponible (archivée).</p>
            )}
          </div>
        )}

        <div className="rounded-[18px] border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <div className="text-sm font-semibold text-ink">Révisions</div>
            <button onClick={() => setReviewOpen(true)} className="text-xs font-medium text-accent">
              Faire le point
            </button>
          </div>
          {!reviews || reviews.length === 0 ? (
            <p className="mt-2 text-xs text-faint">Aucune révision pour l’instant.</p>
          ) : (
            <div className="mt-3 flex flex-col gap-3">
              {reviews.map((r, i) => (
                <div key={r.id} className={i > 0 ? 'border-t border-line-soft pt-3' : ''}>
                  <div className="text-xs text-faint">
                    {format(new Date(r.date), 'd MMM yyyy · HH:mm', { locale: fr })}
                  </div>
                  <p className="mt-1 text-sm text-ink">{r.note}</p>
                  {r.newTargetDate && (
                    <div className="mt-1 text-xs text-accent">Nouvelle date cible : {r.newTargetDate}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {goal.status === 'active' && (
          <div className="flex gap-2">
            <button
              onClick={() => void setGoalStatus(goal.id, 'completed')}
              className="flex-1 rounded-xl bg-accent py-2.5 text-sm font-medium text-frame"
            >
              Marquer terminé
            </button>
            <button
              onClick={() => void setGoalStatus(goal.id, 'abandoned')}
              className="flex-1 rounded-xl border border-line py-2.5 text-sm font-medium text-muted"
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

function StatCard({ value, label, accent, danger }: { value: string; label: string; accent?: boolean; danger?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-2.5 py-[15px] text-center">
      <div
        className={`truncate font-mono text-[17px] font-medium leading-none ${
          danger ? 'text-[#E0709A]' : accent ? 'text-accent' : 'text-ink'
        }`}
      >
        {value}
      </div>
      <div className="mt-1.5 text-[11px] text-muted">{label}</div>
    </div>
  );
}

function QuantitativeChart({
  tracking,
  measurements,
}: {
  tracking: Extract<Goal['tracking'], { type: 'QUANTITATIVE' }>;
  measurements: { date: string; value: number }[];
}) {
  const data = [...measurements].sort((a, b) => (a.date < b.date ? -1 : 1));
  return (
    <div className="rounded-[18px] border border-line bg-surface px-4 py-[18px]">
      <div className="mb-3 text-sm font-semibold text-ink">Évolution</div>
      {/* Le conteneur dimensionné reste toujours monté (même vide) : si on ne le
          monte qu'au moment où `data` devient non vide, ResponsiveContainer mesure
          sa taille dans le même tick que l'apparition de son parent et se fige à
          0×0 (ResizeObserver rate la première mesure). */}
      <div className="flex h-[160px] items-center justify-center">
        {data.length === 0 ? (
          <p className="text-sm text-faint">Aucun relevé pour l’instant.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="#23262E" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => format(new Date(d), 'd MMM', { locale: fr })}
                tick={{ fill: '#6E7079', fontSize: 9.5, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fill: '#6E7079', fontSize: 9.5 }} axisLine={false} tickLine={false} width={36} />
              <ReferenceLine y={tracking.targetValue} stroke="#3A4150" strokeDasharray="4 4" />
              <Line type="monotone" dataKey="value" stroke="#7C8BFF" strokeWidth={2} dot={{ r: 3 }} />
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
    <div className="rounded-[18px] border border-line bg-surface px-4 py-[18px]">
      <div className="mb-3 text-sm font-semibold text-ink">Évolution hebdomadaire</div>
      <div className="flex h-[160px] items-center justify-center">
        {points.length === 0 ? (
          <p className="text-sm text-faint">Pas encore de données sur cette période.</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="#23262E" vertical={false} />
              <XAxis
                dataKey="weekStart"
                tickFormatter={(d: string) => format(new Date(d), 'd MMM', { locale: fr })}
                tick={{ fill: '#6E7079', fontSize: 9.5, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis domain={[0, 100]} tick={{ fill: '#6E7079', fontSize: 9.5 }} axisLine={false} tickLine={false} width={36} />
              <Line type="monotone" dataKey="pct" stroke="#7C8BFF" strokeWidth={2} dot={{ r: 3 }} />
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
    <div className="rounded-[18px] border border-line bg-surface p-4">
      <div className="mb-3 text-sm font-semibold text-ink">Jalons</div>
      {milestones.length === 0 ? (
        <p className="mb-3 text-xs text-faint">Aucun jalon pour l’instant.</p>
      ) : (
        <div className="mb-3 flex flex-col gap-2">
          {milestones.map((m, i) => (
            <div key={m.id} className="flex items-center gap-2.5 rounded-xl border border-line bg-frame/40 px-3 py-2.5">
              <button
                onClick={() => void toggleMilestone(m.id)}
                aria-pressed={m.done}
                aria-label={m.done ? 'Marquer non fait' : 'Marquer fait'}
                className="shrink-0"
              >
                {m.done ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-frame">
                    <Icon name="check" size={13} stroke={2.5} />
                  </span>
                ) : (
                  <span className="block h-6 w-6 rounded-full border-2 border-ring-empty" />
                )}
              </button>
              <span className={`min-w-0 flex-1 truncate text-sm ${m.done ? 'text-faint line-through' : 'text-ink'}`}>
                {m.title}
              </span>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  onClick={() => void reorderMilestone(m.id, 'up')}
                  disabled={i === 0}
                  aria-label="Monter"
                  className="flex h-6 w-6 items-center justify-center text-faint hover:text-ink disabled:opacity-30"
                >
                  <Icon name="chevronUp" size={14} />
                </button>
                <button
                  onClick={() => void reorderMilestone(m.id, 'down')}
                  disabled={i === milestones.length - 1}
                  aria-label="Descendre"
                  className="flex h-6 w-6 items-center justify-center text-faint hover:text-ink disabled:opacity-30"
                >
                  <Icon name="chevronDown" size={14} />
                </button>
                <button
                  onClick={() => void deleteMilestone(m.id)}
                  aria-label="Supprimer"
                  className="flex h-6 w-6 items-center justify-center text-faint hover:text-ink"
                >
                  <Icon name="trash" size={13} />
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
          placeholder="Nouveau jalon"
          onKeyDown={(e) => {
            if (e.key === 'Enter') void handleAdd();
          }}
          className="flex-1 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
        />
        <button
          onClick={() => void handleAdd()}
          disabled={!title.trim()}
          className="rounded-xl bg-accent px-4 text-sm font-medium text-frame disabled:opacity-40"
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
    <div className="rounded-[18px] border border-line bg-surface p-4">
      <div className="mb-3 text-sm font-semibold text-ink">Ajouter un relevé</div>
      <div className="flex gap-2">
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={`Valeur (${unit})`}
          className="flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
        />
        <button
          onClick={() => void handleAdd()}
          disabled={!valid}
          className="rounded-xl bg-accent px-4 text-sm font-medium text-frame disabled:opacity-40"
        >
          Ajouter
        </button>
      </div>
      {value.trim() !== '' && !valid && (
        <p className="mt-2 text-xs text-[#E0709A]">
          Valeur entre -{MAX_QUANTITY_VALUE.toLocaleString('fr-FR')} et{' '}
          {MAX_QUANTITY_VALUE.toLocaleString('fr-FR')}.
        </p>
      )}
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note (optionnel)"
        className="mt-2.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
      />
    </div>
  );
}
