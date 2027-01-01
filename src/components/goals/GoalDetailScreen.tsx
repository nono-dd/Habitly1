import { useState, type ReactNode } from 'react';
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
  goalReadings,
  goalSummary,
  feedFactor,
  linkedHabitId,
  daysRemaining,
  qualitativeWeeklySeries,
  sortMeasurements,
} from '../../lib/goals.ts';
import { describeRecord, getCurrentStreak, recentRecord, streakUnit } from '../../lib/streaks.ts';
import { formatNumber, formatPct, plural, unitFor } from '../../lib/tracking.ts';
import { unitName } from '../../constants/measures.ts';
import { HABIT_NAME_MAX_LENGTH } from '../../lib/validation.ts';
import { Icon } from '../ui/Icon.tsx';
import { MenuItem } from '../ui/MenuItem.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import {
  BackHeader,
  Field,
  HabitTile,
  IconButton,
  clickableCard,
  inputClass,
  linkButton,
  pageWidth,
  press,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';
import { GoalCard, longDate } from './GoalCard.tsx';
import { GoalReached } from './GoalReached.tsx';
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

const PRIORITY_LABEL: Record<GoalPriority, string> = { low: 'Basse', medium: 'Moyenne', high: 'Haute' };
const METHOD_LABEL: Record<Goal['tracking']['type'], string> = {
  QUANTITATIVE: 'Atteindre une valeur',
  MILESTONES: 'Accomplir des étapes',
  QUALITATIVE: 'Maintenir une régularité',
};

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
  const [panel, setPanel] = useState<'menu' | 'close' | 'delete' | null>(null);

  const tracking = goal.tracking;
  const habitId = linkedHabitId(goal);
  // Archivée, une habitude n'a plus de régularité à juger ; ses quantités, elles, restent.
  const linkedHabit = habitId ? habits?.find((h) => h.id === habitId) : undefined;
  /* Seule l'habitude liée est tracée ici : la lire par son index plutôt que de
     relire tout l'historique de toutes les habitudes pour n'en garder qu'une. */
  const habitLogsRead = useLogsOfHabit(habitId);
  const habitLogs = habitLogsRead ?? [];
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
  const summary = goalSummary(goal, context);
  const facts = goalFacts(goal, context);
  const active = goal.status === 'active';
  const ready = !loading && milestones !== undefined && measurements !== undefined && habitLogsRead !== undefined;
  const forecast =
    active && tracking.type === 'QUANTITATIVE' ? goalForecast(tracking, readings, today) : null;
  const remaining = daysRemaining(goal, today);

  const close = (status: GoalStatus) => {
    setPanel(null);
    void changeGoalStatus(goal, status);
  };

  const streak = linkedHabit ? getCurrentStreak(linkedHabit, habitLogs, today) : 0;
  const record = linkedHabit && streak === 0 ? recentRecord(linkedHabit, habitLogs, today) : null;

  return (
    <div>
      <BackHeader title="" parent={parent} onBack={onBack}>
        <button
          type="button"
          aria-label="Options de l’objectif"
          onClick={() => setPanel('menu')}
          className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-brand-blue ${press}`}
        >
          <Icon name="dots" size={24} />
        </button>
      </BackHeader>

      {/* Ordinateur : la carte et ce qui la fait avancer à gauche, le suivi à droite. */}
      <div className={`${pageWidth} grid min-w-0 gap-7 py-5 md:pt-6 xl:grid-cols-2 xl:items-start xl:gap-x-8`}>
        <div className="flex min-w-0 flex-col gap-6">
          <GoalCard goal={goal} context={context} size="grand">
            {ready && active && <GoalReached goalId={goal.id} reached={summary.reached} />}
          </GoalCard>

          {active && summary.reached && (
            <div>
              <p className="mb-3 text-base leading-normal text-ink">
                <strong className="font-semibold">Cible atteinte.</strong> L’objectif reste ouvert tant que tu ne le clôtures pas.
              </p>
              <button className={primaryButton} onClick={() => close('completed')}>Clôturer l’objectif</button>
            </div>
          )}
          {!active && (
            <button onClick={() => close('active')} className={`${secondaryButton} self-start`}>
              Rouvrir l’objectif
            </button>
          )}
          {goal.sourceRemoved && (
            <p className="text-base text-ink">
              Une habitude liée a été supprimée. Seules les données restantes sont comptées.
              {goal.status === 'completed' && !summary.reached && (
                <strong className="block font-semibold">Réussite historique non vérifiable.</strong>
              )}
            </p>
          )}

          {tracking.type === 'QUANTITATIVE' && (
            <MeasurementSection
              fed={habitId !== undefined}
              closed={!active}
              goalId={goal.id}
              tracking={tracking}
              last={sortMeasurements(readings).at(-1)?.value}
              measurements={measurements ?? []}
            />
          )}
          {tracking.type === 'MILESTONES' && <MilestonesSection closed={!active} goalId={goal.id} milestones={milestones ?? []} />}

          {habitId && (
            <section>
              <h2 className={sectionTitle}>Habitude liée</h2>
              {linkedHabit ? (
                <button
                  onClick={() => onOpenHabit?.(linkedHabit, habitLogs)}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-[20px] bg-surface px-4 py-3 text-left ${clickableCard}`}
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
                  <Icon name="chevronRight" size={20} className="shrink-0 text-ink" />
                </button>
              ) : (
                <p className="text-sm text-muted">{habits ? 'Habitude supprimée.' : ''}</p>
              )}
              {linkedHabit && (
                <p className="mt-2 text-sm text-muted">
                  {tracking.type !== 'QUANTITATIVE'
                    ? 'L’objectif se met à jour avec elle.'
                    : feedFactor(linkedHabit, tracking.unit) === null
                      ? `Elle ne se compte plus en ${unitName(tracking.unit)} : ses quantités ne s’ajoutent plus ici.`
                      : 'Chaque quantité notée s’ajoute ici toute seule.'}
                </p>
              )}
            </section>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-7">
          <dl className="border-t border-control">
            <Fact label="Méthode">{METHOD_LABEL[tracking.type]}</Fact>
            {tracking.type === 'QUANTITATIVE' && (
              <Fact label="Valeur de départ">
                {formatNumber(tracking.startValue)} {unitFor(tracking.startValue, tracking.unit)}
              </Fact>
            )}
            <Fact label="Dates">
              Du {longDate(goal.startDate)} au {longDate(goal.targetDate)}
            </Fact>
            {/* La date promise et celle que les relevés laissent prévoir sont deux choses. */}
            {forecast && <Fact label={habitId ? 'À ce rythme' : 'Au rythme de tes valeurs'}>{describeForecast(forecast)}</Fact>}
            {goal.priority !== 'medium' && <Fact label="Priorité">{PRIORITY_LABEL[goal.priority]}</Fact>}
            {goal.category && <Fact label="Catégorie">{goal.category}</Fact>}
            {goal.description && <Fact label="Description">{goal.description}</Fact>}
          </dl>

          {tracking.type === 'QUANTITATIVE' && <QuantitativeChart tracking={tracking} measurements={readings} />}
          {linkedHabit && tracking.type === 'QUALITATIVE' && (
            <QualitativeChart goal={goal} habit={linkedHabit} logs={habitLogs} today={today} />
          )}

          <section>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-ink">Points d’étape</h2>
              <button onClick={() => setReviewOpen(true)} className={linkButton}>Faire le point</button>
            </div>
            {!reviews || reviews.length === 0 ? (
              <p className="text-sm text-muted">Note où tu en es, quand tu veux.</p>
            ) : (
              <ul className="mt-2 overflow-hidden rounded-[20px] bg-surface px-4">
                {reviews.map((r, i) => (
                  <li key={r.id} className={`py-3 ${i > 0 ? 'border-t border-line' : ''}`}>
                    <div className="text-sm text-muted">{format(new Date(r.date), "d MMM yyyy 'à' HH:mm", { locale: fr })}</div>
                    <p className="mt-0.5 break-words text-base text-ink">{r.note}</p>
                    {r.newTargetDate && (
                      <div className="mt-1 text-sm font-semibold text-ink">Nouvelle échéance : {longDate(r.newTargetDate)}</div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {panel === 'menu' && (
        <Sheet labelledBy="options-titre" onClose={() => setPanel(null)} look="menu">
          <h2 id="options-titre" className="sr-only">Options de l’objectif</h2>
          {/* Clôturé, sa cible et ses dates expliquent son résultat : rouvrir d'abord. */}
          {active && <MenuItem icon="pen" label="Modifier" onClick={() => { setPanel(null); onEdit(goal); }} />}
          {active && <MenuItem icon="flag" label="Clôturer" onClick={() => setPanel('close')} />}
          {active && <div className="mx-3 my-1.5 border-t border-line" />}
          <MenuItem icon="trash" label="Supprimer" danger onClick={() => setPanel('delete')} />
        </Sheet>
      )}
      {panel === 'close' && (
        <Sheet labelledBy="cloture-titre" onClose={() => setPanel(null)}>
          <h2 id="cloture-titre" className="titre text-[22px] leading-tight text-ink">Clôturer cet objectif ?</h2>
          <p className="mt-3 text-base leading-normal text-ink">
            {remaining >= 0 && !summary.reached && 'La période n’est pas finie. '}Il restera dans les objectifs clôturés, et tu pourras le rouvrir.
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button className={primaryButton} onClick={() => close('completed')}>Marquer terminé</button>
            <button className={secondaryButton} onClick={() => close('abandoned')}>Arrêter l’objectif</button>
            <button className={secondaryButton} onClick={() => setPanel(null)}>Garder ouvert</button>
          </div>
        </Sheet>
      )}
      {panel === 'delete' && (
        <ConfirmDialog
          title="Supprimer cet objectif ?"
          message="Il sera définitivement effacé de l’appareil, avec ses étapes, ses valeurs et ses points d’étape. Tes habitudes et tes tâches restent. Une ancienne sauvegarde peut encore le contenir."
          destructive
          confirmLabel="Supprimer"
          cancelLabel="Garder"
          onCancel={() => setPanel(null)}
          onConfirm={async () => {
            await deleteGoal(goal.id);
            onBack();
          }}
        />
      )}
      {reviewOpen && (
        <GoalReviewSheet
          goalId={goal.id}
          startDate={goal.startDate}
          currentTargetDate={goal.targetDate}
          state={facts ?? (tracking.type === 'QUALITATIVE' ? 'Progression non disponible' : `${summary.value} ${summary.caption}`)}
          remaining={
            !active
              ? null
              : remaining < 0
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

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-b border-control py-2.5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-base font-semibold text-ink">{children}</dd>
    </div>
  );
}

const sectionTitle = 'mb-2.5 text-base font-semibold text-ink';
/** Graduations : aux couleurs du système. */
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
    <div className="rounded-card bg-surface px-4 py-4">
      <h2 className={sectionTitle}>Évolution</h2>
      {/* Le conteneur dimensionné reste toujours monté (même vide) : si on ne le
          monte qu'au moment où `data` devient non vide, ResponsiveContainer mesure
          sa taille dans le même tick que l'apparition de son parent et se fige à
          0×0 (ResizeObserver rate la première mesure). */}
      <div className="flex h-[160px] items-center justify-center md:h-[260px] xl:h-[300px]">
        {data.length === 0 ? (
          <p className="text-sm text-muted">Aucune valeur pour l’instant.</p>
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
              <Line isAnimationActive={false} type="monotone" dataKey="value" stroke="var(--color-action-primary)" strokeWidth={3} dot={data.length > 40 ? false : { r: 3 }} />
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
    <div className="rounded-card bg-surface px-4 py-4">
      <h2 className={sectionTitle}>Évolution hebdomadaire</h2>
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
              <Line isAnimationActive={false} type="monotone" dataKey="pct" connectNulls stroke="var(--color-action-primary)" strokeWidth={3} dot={{ r: 3, fill: 'var(--color-action-primary)' }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function MilestonesSection({ goalId, milestones, closed }: { goalId: string; milestones: Milestone[]; closed: boolean }) {
  const [title, setTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [sorting, setSorting] = useState(false);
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
    <section>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-ink">Étapes</h2>
        {milestones.length > 0 && !closed && (
          <button type="button" className={linkButton} aria-pressed={sorting} onClick={() => setSorting(!sorting)}>
            {sorting ? 'Terminé' : 'Ranger les étapes'}
          </button>
        )}
      </div>
      <div className="ts">
        {milestones.length === 0 && <p className="px-4 pt-4 text-base text-ink">Aucune étape pour l’instant.</p>}
        <ul>
          {milestones.map((m, i) => (
            <li key={m.id} className={`tl ${m.done ? 'fini' : ''}`}>
              <label className="case">
                <input type="checkbox" aria-label={m.title} checked={m.done} disabled={closed} onChange={() => void toggleMilestone(m.id)} />
              </label>
              <span className="tn min-w-0 flex-1 py-3.5">{m.title}</span>
              {sorting && !closed && (
                <span className="-mr-2 flex shrink-0">
                  <IconButton icon="chevronUp" label={`Monter : ${m.title}`} disabled={i === 0} className={rowButton} onClick={() => void reorderMilestone(m.id, 'up')} />
                  <IconButton icon="chevronDown" label={`Descendre : ${m.title}`} disabled={i === milestones.length - 1} className={rowButton} onClick={() => void reorderMilestone(m.id, 'down')} />
                  <IconButton icon="trash" label={`Supprimer : ${m.title}`} className={rowButton} onClick={() => void remove(m.id)} />
                </span>
              )}
            </li>
          ))}
        </ul>
        {closed ? null : adding ? (
          <form
            noValidate
            className="grid gap-4 p-4"
            onSubmit={(e) => {
              e.preventDefault();
              void form.submit(handleAdd);
            }}
          >
            <Field label="Nouvelle étape" htmlFor="nouvelle-etape" error={form.error('nouvelle-etape')}>
              <input
                {...form.field('nouvelle-etape')}
                autoFocus
                value={title}
                maxLength={HABIT_NAME_MAX_LENGTH}
                onChange={(e) => setTitle(e.target.value)}
                className={inputClass}
              />
            </Field>
            <div className="flex flex-wrap gap-3">
              <button type="submit" className={primaryButton}>Ajouter</button>
              <button type="button" className={secondaryButton} onClick={() => { setAdding(false); setTitle(''); form.forget(); }}>
                Annuler
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="tp" onClick={() => setAdding(true)}>
            <Icon name="plus" size={24} />
            Ajouter une étape
          </button>
        )}
      </div>
    </section>
  );
}

const rowButton = '!w-10 text-ink hover:bg-hover disabled:!text-line';
