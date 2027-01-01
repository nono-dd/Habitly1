import { useMemo, useRef, useState } from 'react';
import type { Challenge, Habit, HabitLog } from '../../db/types.ts';
import { createChallenge, deleteChallenge } from '../../hooks/useChallenges.ts';
import { createHabit, useActiveHabits } from '../../hooks/useHabits.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { confirmSaved } from '../../hooks/useNotice.ts';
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
import { describeTracking } from '../../lib/dayWords.ts';
import { describeFrequency } from '../../lib/frequency.ts';
import { habitFromPhrase } from '../../lib/habitFromPhrase.ts';
import { plural } from '../../lib/tracking.ts';
import { parseQuantity } from '../../lib/validation.ts';
import { HabitPicker } from '../ui/HabitPicker.tsx';
import { Icon } from '../ui/Icon.tsx';
import { NumberInput } from '../ui/NumberInput.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import {
  Field,
  HabitTile,
  IconButton,
  ProgressBar,
  SheetActions,
  inputClass,
  linkButton,
} from '../ui/kit.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { GoalReached } from './GoalReached.tsx';

/** Défis mensuels (« 20 jours de méditation en novembre ») — section de l'écran
 *  Objectifs. Création via un bottom sheet minimal (`ChallengeForm`, ouvert depuis le haut
 *  de l'écran), suppression au tap corbeille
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
  challenges: Challenge[];
  /** Toutes, archivées comprises : un défi survit à l'archivage. */
  habits: Habit[];
  /** Logs groupés par habitude, fournis par `GoalsScreen`. Cette section vit
   *  toujours DANS cet écran, qui lit déjà tous les logs : les relire ici ferait
   *  deux abonnements à la table entière, donc deux relectures complètes de
   *  l'historique à chaque check-in. */
  logsByHabit: Map<string, HabitLog[]>;
}

export function ChallengeSection({ challenges, habits, logsByHabit }: ChallengeSectionProps) {
  const today = useToday();

  const habitsById = useMemo(() => new Map(habits.map((h) => [h.id, h])), [habits]);

  const sorted = useMemo(() => sortChallenges(challenges, today), [challenges, today]);

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 className="text-xl titre text-ink">Défis mensuels</h2>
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
  const current = challenge.month === currentMonth(useToday());

  return (
    <div className="relative rounded-card bg-surface p-4">
      {current && <GoalReached goalId={challenge.id} reached={progress.status === 'success'} label="Défi réussi" />}
      <div className="flex items-start gap-3">
        {habit && <HabitTile habit={habit} />}
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold leading-snug text-ink">
            {habitName} : {plural(challenge.targetDays, 'jour')}
          </h3>
          <div className="mt-0.5 text-sm text-muted first-letter:uppercase">
            {monthLabel(challenge.month)}
          </div>
        </div>
        <IconButton
          icon="trash"
          label="Supprimer le défi"
          onClick={() => setConfirmDelete(true)}
          className="-mr-2 -mt-1.5 text-muted hover:text-danger"
        />
      </div>

      <div className="mt-4">
        <ProgressBar pct={progress.pct} />
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-sm text-muted">
        <span className="font-semibold text-ink">
          {progress.done} / {plural(progress.target, 'jour')}
        </span>
        <span className="flex gap-x-3">
          {progress.status === 'ongoing' && <span>{plural(progress.daysLeft, 'jour')} {progress.daysLeft < 2 ? 'restant' : 'restants'}</span>}
          <span className={`font-semibold ${STATUS_CLASS[progress.status]}`}>
            {STATUS_LABEL[progress.status]}
          </span>
        </span>
      </div>

      {habit && progress.status === 'ongoing' && progress.best < progress.target && (
        <p className="mt-2 text-sm text-ink">
          Au mieux {plural(progress.best, 'jour')} ce mois-ci. Un jour oublié ? Coche-le dans le calendrier de l’habitude.
        </p>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Supprimer ce défi ?"
          message={`« ${habitName} : ${plural(challenge.targetDays, 'jour')} » (${monthLabel(challenge.month)}) sera définitivement supprimé. Tes check-ins, eux, ne sont pas touchés.`}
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

export function ChallengeForm({
  challenges,
  logsByHabit,
  onClose,
}: {
  challenges: Challenge[];
  logsByHabit: Map<string, HabitLog[]>;
  onClose: () => void;
}) {
  const habits = useActiveHabits();
  const today = useToday();
  const thisMonth = currentMonth(today);
  const [habitId, setHabitId] = useState('');
  const [wantsNew, setWantsNew] = useState(false);
  const [phrase, setPhrase] = useState('');
  /** Déjà créée, si seul le défi a échoué : réessayer n'en crée pas une deuxième. */
  const created = useRef<{ key: string; id: string } | null>(null);
  const [month, setMonth] = useState(thisMonth);
  /** `null` tant que rien n'est tapé : le nombre proposé suit alors l'habitude et le mois. */
  const [typedDays, setTypedDays] = useState<string | null>(null);
  const [firstMonth] = useState(month);

  useUnsavedGuard(habitId !== '' || phrase.trim() !== '' || month !== firstMonth || typedDays !== null);
  const close = () => leave(onClose);

  // Firefox et Safari n'ont pas de sélecteur de mois sur ordinateur : il s'y tape à la main.
  const monthOk = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  // Sans aucune habitude, il n'y a rien à choisir : on en crée une d'emblée.
  const creating = wantsNew || habits?.length === 0;
  const fresh = useMemo(
    () => (creating ? habitFromPhrase(phrase, (habits ?? []).map((h) => h.color), today) : null),
    [creating, phrase, habits, today],
  );
  const habit = creating ? undefined : habits?.find((h) => h.id === habitId);
  const known = habit !== undefined || !!fresh?.draft.name;
  // Un mois passé se refuse déjà pour lui-même : pas de second reproche sur les jours.
  const room = monthOk && month >= thisMonth ? challengeRoom(habit, (habit && logsByHabit.get(habit.id)) ?? [], month, today) : null;
  const done = room?.done ?? 0;
  // Un défi réussi laisse la place à un plus grand ; en cours, le second ferait doublon.
  const taken = !!habit && challenges.some((c) => c.habitId === habit.id && c.month === month && done < c.targetDays);
  const most = room ? done + room.left : 31;
  const targetDays = typedDays ?? String(Math.min(Math.max(20, done + 1), most));
  const target = parseQuantity(targetDays);

  const form = useFormCheck({
    'defi-habitude': !creating && !habit && 'Choisis l’habitude à tenir.',
    'defi-nouvelle':
      !!fresh &&
      (!fresh.draft.name
        ? 'Décris l’habitude à créer, par exemple « Lire 20 pages ».'
        : !!fresh.unsupported && `L’app ne sait pas suivre « ${fresh.unsupported} ». Indique des jours, ou un nombre de jours par semaine.`),
    'defi-mois': !monthOk
      ? 'Choisis un mois.'
      : month < thisMonth
        ? 'Ce mois est passé : choisis le mois en cours ou un mois à venir.'
        : taken && 'Cette habitude a déjà un défi ce mois-là : choisis un autre mois.',
    'defi-jours':
      target === null || !Number.isInteger(target)
        ? 'Indique un nombre de jours, sans virgule.'
        : // Le maximum dépend de l'habitude : sans elle, c'est elle qu'on demande.
          known &&
          (done === most
            ? 'Tous les jours de ce mois sont déjà faits : choisis un autre mois.'
            : target > most
              ? `${plural(most, 'jour')} au maximum : il n’en reste pas plus ce mois-là.`
              : target <= done && `Tu en as déjà fait ${done} ce mois-là : vise plus.`),
  });

  async function save() {
    let id = habitId;
    if (fresh) {
      const key = phrase.trim();
      if (created.current?.key !== key) created.current = { key, id: await createHabit(fresh.draft) };
      id = created.current.id;
    }
    await createChallenge({ habitId: id, month, targetDays: target! });
    const name = fresh ? fresh.draft.name : habit!.name;
    confirmSaved(`${fresh ? `« ${name} » est ajoutée. ` : ''}Défi lancé : ${name}, ${plural(target!, 'jour')}.`);
    onClose();
  }

  return (
    <Sheet labelledBy="defi-titre" onClose={close}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(save);
        }}
      >
        <h2 id="defi-titre" className="mb-5 text-xl titre text-ink">
          Nouveau défi mensuel
        </h2>

          <div className="flex flex-col gap-5">
            {fresh ? (
              <Field label="Nouvelle habitude" htmlFor="defi-nouvelle" error={form.error('defi-nouvelle')}>
                <input
                  {...form.field('defi-nouvelle')}
                  autoFocus
                  autoComplete="off"
                  value={phrase}
                  maxLength={140}
                  placeholder="ex. Lire 20 pages"
                  onChange={(e) => setPhrase(e.target.value)}
                  className={inputClass}
                />
                {fresh.draft.name && (
                  <div className="mt-2 flex items-center gap-3 rounded-chip bg-surface px-3 py-2">
                    <HabitTile habit={fresh.draft} size={36} />
                    <span className="min-w-0">
                      <span className="block break-words text-base font-semibold leading-snug text-ink">{fresh.draft.name}</span>
                      <span className="block text-sm text-muted first-letter:uppercase">
                        {describeTracking(fresh.draft)} · {describeFrequency(fresh.draft.frequency)}
                      </span>
                    </span>
                  </div>
                )}
                <p className="mt-2 text-sm text-muted">Elle sera créée avec le défi. Tu pourras tout modifier dans sa fiche.</p>
                {!!habits?.length && (
                  <button type="button" className={linkButton} onClick={() => setWantsNew(false)}>
                    Choisir une habitude existante
                  </button>
                )}
              </Field>
            ) : (
              <Field label="Habitude" error={form.error('defi-habitude')}>
                <HabitPicker id="defi-habitude" habits={habits ?? []} value={habitId} onChange={setHabitId} />
                <button type="button" className={`${linkButton} mt-1`} onClick={() => setWantsNew(true)}>
                  <Icon name="plus" size={20} />
                  Créer une nouvelle habitude
                </button>
              </Field>
            )}

            <Field label="Mois" htmlFor="defi-mois" error={form.error('defi-mois')}>
              <input
                {...form.field('defi-mois')}
                type="month"
                min={thisMonth}
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className={inputClass}
              />
            </Field>

            <Field label="Jours visés" htmlFor="defi-jours" error={form.error('defi-jours')}>
              <NumberInput
                {...form.field('defi-jours')}
                inputMode="numeric"
                value={targetDays}
                onChange={setTypedDays}
                unit="jours"
                steps={{
                  lower: target !== null && target > done + 1 ? Math.min(target - 1, most) : null,
                  higher: target === null || target <= done ? Math.min(done + 1, most) : target < most ? target + 1 : null,
                }}
              />
              {/* Un défi lancé en cours de mois peut être perdu d'avance : on le dit avant. */}
              {known && room && !form.error('defi-jours') && (
                <p role="status" className="mt-2 text-sm text-muted">
                  {done > 0 && `Déjà ${plural(done, 'jour')} ce mois-là. `}
                  Tu peux en viser {most} au maximum.
                </p>
              )}
            </Field>
          </div>

        <SheetActions label="Lancer le défi" onCancel={close} />
      </form>
    </Sheet>
  );
}
