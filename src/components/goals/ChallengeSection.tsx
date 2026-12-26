import { useMemo, useState } from 'react';
import type { Challenge, Habit, HabitLog } from '../../db/types.ts';
import { useAllChallenges, createChallenge, deleteChallenge } from '../../hooks/useChallenges.ts';
import { useActiveHabits, useAllHabits } from '../../hooks/useHabits.ts';
import { useToday } from '../../hooks/useToday.ts';
import { leave, useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import {
  challengeProgress,
  challengeRoom,
  sortChallenges,
  monthLabel,
  currentMonth,
  type ChallengeStatus,
} from '../../lib/challenges.ts';
import { plural } from '../../lib/tracking.ts';
import { Icon } from '../ui/Icon.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import {
  Field,
  HabitTile,
  IconButton,
  ProgressBar,
  inputClass,
  primaryButton,
  secondaryButton,
} from '../ui/kit.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

/** Défis mensuels (« 20 jours de méditation en novembre ») — section de l'écran
 *  Objectifs. Création via un bottom sheet minimal, suppression au tap corbeille
 *  (avec confirmation) : pas d'édition, un défi se retente le mois suivant. */

const STATUS_CLASS: Record<ChallengeStatus, string> = {
  ongoing: 'text-ink',
  success: 'text-success',
  failed: 'text-muted',
  upcoming: 'text-muted',
};
const STATUS_LABEL: Record<ChallengeStatus, string> = {
  ongoing: 'En cours',
  success: 'Réussi',
  failed: 'Manqué',
  upcoming: 'À venir',
};

interface ChallengeSectionProps {
  /** Logs groupés par habitude, fournis par `GoalsScreen`. Cette section vit
   *  toujours DANS cet écran, qui lit déjà tous les logs : les relire ici ferait
   *  deux abonnements à la table entière, donc deux relectures complètes de
   *  l'historique à chaque check-in. */
  logsByHabit: Map<string, HabitLog[]>;
}

export function ChallengeSection({ logsByHabit }: ChallengeSectionProps) {
  const challenges = useAllChallenges();
  const allHabits = useAllHabits();
  const today = useToday();
  const [formOpen, setFormOpen] = useState(false);

  const habitsById = useMemo(() => new Map((allHabits ?? []).map((h) => [h.id, h])), [allHabits]);

  const sorted = useMemo(() => sortChallenges(challenges ?? [], today), [challenges, today]);

  if (challenges === undefined) return null;

  return (
    <section className="mt-6 flex flex-col gap-3 xl:mt-0">
      <div>
        <h2 className="text-xl font-extrabold tracking-tight text-ink">Défis mensuels</h2>
        {sorted.length === 0 && (
          <p className="mt-1 text-base text-muted">
            Fixe-toi un cap sur un mois, par exemple 20 jours de méditation.
          </p>
        )}
      </div>

      {sorted.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-1">
          {sorted.map((c) => (
            <ChallengeCard
              key={c.id}
              challenge={c}
              habit={habitsById.get(c.habitId)}
              progress={challengeProgress(
                c,
                habitsById.get(c.habitId),
                logsByHabit.get(c.habitId) ?? [],
                today,
              )}
            />
          ))}
        </div>
      )}

      <button onClick={() => setFormOpen(true)} className={`${secondaryButton} sm:self-start`}>
        <Icon name="flame" size={18} />
        <span>Nouveau défi</span>
      </button>

      {formOpen && <ChallengeForm logsByHabit={logsByHabit} onClose={() => setFormOpen(false)} />}
    </section>
  );
}

function ChallengeCard({
  challenge,
  habit,
  progress,
}: {
  challenge: Challenge;
  /** Absente si l'habitude a été supprimée depuis. */
  habit: Habit | undefined;
  progress: ReturnType<typeof challengeProgress>;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const habitName = habit?.name ?? 'Habitude supprimée';

  return (
    <div className="rounded-card bg-surface p-4">
      <div className="flex items-start gap-3">
        {habit && <HabitTile habit={habit} />}
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold leading-snug text-ink">
            {plural(challenge.targetDays, 'jour')} de {habitName}
          </h3>
          <div className="mt-0.5 text-sm text-muted first-letter:uppercase">
            {monthLabel(challenge.month)}
          </div>
        </div>
        <IconButton
          icon="trash"
          label="Supprimer le défi"
          onClick={() => setConfirmDelete(true)}
          className="-mr-2 -mt-1.5 text-faint hover:text-danger"
        />
      </div>

      <div className="mt-4">
        <ProgressBar pct={progress.pct} {...(habit ? { color: habit.color } : {})} />
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-sm text-muted">
        <span className="font-semibold text-ink">
          {progress.done} / {plural(progress.target, 'jour')}
        </span>
        <span className="flex gap-x-3">
          {progress.status === 'ongoing' && <span>{progress.daysLeft} j {progress.daysLeft < 2 ? 'restant' : 'restants'}</span>}
          <span className={`font-semibold ${STATUS_CLASS[progress.status]}`}>
            {STATUS_LABEL[progress.status]}
          </span>
        </span>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Supprimer ce défi ?"
          message={`« ${plural(challenge.targetDays, 'jour')} de ${habitName} » (${monthLabel(challenge.month)}) sera définitivement supprimé. Tes check-ins, eux, ne sont pas touchés.`}
          confirmLabel="Supprimer"
          destructive
          onConfirm={() => {
            setConfirmDelete(false);
            void deleteChallenge(challenge.id);
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}

function ChallengeForm({
  logsByHabit,
  onClose,
}: {
  logsByHabit: Map<string, HabitLog[]>;
  onClose: () => void;
}) {
  const habits = useActiveHabits();
  const today = useToday();
  const [habitId, setHabitId] = useState('');
  const [month, setMonth] = useState(() => currentMonth(today));
  const [targetDays, setTargetDays] = useState('20');
  const [firstMonth] = useState(month);

  useUnsavedGuard(habitId !== '' || month !== firstMonth || targetDays.trim() !== '20');
  const close = () => leave(onClose);

  const target = Number(targetDays);
  const valid = habitId !== '' && /^\d{4}-\d{2}$/.test(month) && Number.isInteger(target) && target >= 1 && target <= 31;

  const habit = habits?.find((h) => h.id === habitId);
  const room =
    habit && /^\d{4}-\d{2}$/.test(month)
      ? challengeRoom(habit, logsByHabit.get(habitId) ?? [], month, today)
      : null;

  async function handleCreate() {
    if (!valid) return;
    await createChallenge({ habitId, month, targetDays: target });
    onClose();
  }

  return (
    <Sheet labelledBy="defi-titre" onClose={close}>
      <h2 id="defi-titre" className="mb-5 text-xl font-extrabold tracking-tight text-ink">
        Nouveau défi mensuel
      </h2>

      <div className="flex flex-col gap-5">
        <Field label="Habitude" htmlFor="challenge-habit">
          <select
            id="challenge-habit"
            value={habitId}
            onChange={(e) => setHabitId(e.target.value)}
            className={inputClass}
          >
            <option value="">Choisir une habitude…</option>
            {(habits ?? []).map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Mois" htmlFor="challenge-month">
            <input
              id="challenge-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Jours visés" htmlFor="challenge-days">
            <input
              id="challenge-days"
              inputMode="numeric"
              value={targetDays}
              onChange={(e) => setTargetDays(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        {/* Un défi lancé en cours de mois peut être perdu d'avance : on le dit avant. */}
        {room && (
          <p role="status" className="-mt-2 text-sm text-muted">
            {room.done > 0 && `Déjà ${plural(room.done, 'jour')} ce mois-là. `}
            {target > room.done + room.left ? (
              <span className="font-semibold text-danger">
                {plural(room.done + room.left, 'jour')} au maximum : cette cible n’est plus possible.
              </span>
            ) : (
              `Encore ${plural(room.left, 'jour')} pour le tenir.`
            )}
          </p>
        )}
      </div>

      <div className="mt-6 flex gap-2">
        <button onClick={close} className={`${secondaryButton} flex-1`}>
          Annuler
        </button>
        <button
          onClick={() => void handleCreate()}
          disabled={!valid}
          className={`${primaryButton} flex-1`}
        >
          Lancer le défi
        </button>
      </div>
    </Sheet>
  );
}
