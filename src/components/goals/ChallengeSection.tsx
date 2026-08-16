import { useMemo, useState } from 'react';
import type { Challenge, HabitLog } from '../../db/types.ts';
import { useAllChallenges, createChallenge, deleteChallenge } from '../../hooks/useChallenges.ts';
import { useActiveHabits, useAllHabits } from '../../hooks/useHabits.ts';
import { useToday } from '../../hooks/useToday.ts';
import {
  challengeProgress,
  sortChallenges,
  monthLabel,
  currentMonth,
  type ChallengeStatus,
} from '../../lib/challenges.ts';
import { tint } from '../../lib/color.ts';
import { FIELD_COLOR } from '../../constants/habitOptions.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

/** Défis mensuels (« 20 jours de méditation en novembre ») — section de l'écran
 *  Objectifs. Création via un bottom sheet minimal, suppression au tap corbeille
 *  (avec confirmation) : pas d'édition, un défi se retente le mois suivant. */

const STATUS_COLOR: Record<ChallengeStatus, string> = {
  ongoing: '#7C8BFF',
  success: '#5CC8A8',
  failed: '#E0709A',
  upcoming: '#6E7079',
};
const STATUS_LABEL: Record<ChallengeStatus, string> = {
  ongoing: 'En cours',
  success: 'Réussi 🎉',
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
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="text-sm font-semibold text-ink">Défis mensuels</div>
      </div>

      {sorted.length === 0 && (
        <p className="text-sm leading-relaxed text-faint">
          Fixe-toi un cap sur un mois, ex. « 20 jours de méditation en novembre ».
        </p>
      )}

      {sorted.map((c) => (
        <ChallengeCard
          key={c.id}
          challenge={c}
          habitName={habitsById.get(c.habitId)?.name ?? 'Habitude supprimée'}
          progress={challengeProgress(c, habitsById.get(c.habitId), logsByHabit.get(c.habitId) ?? [], today)}
        />
      ))}

      <button
        onClick={() => setFormOpen(true)}
        className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-line py-3 text-sm font-medium text-muted hover:text-ink"
      >
        <Icon name="flame" size={16} />
        Nouveau défi
      </button>

      {formOpen && <ChallengeForm onClose={() => setFormOpen(false)} />}
    </div>
  );
}

function ChallengeCard({
  challenge,
  habitName,
  progress,
}: {
  challenge: Challenge;
  habitName: string;
  progress: ReturnType<typeof challengeProgress>;
}) {
  const color = STATUS_COLOR[progress.status];
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="flex flex-col gap-2.5 rounded-card border border-line bg-surface px-4 py-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-base font-medium text-ink">
            {challenge.targetDays} jours de {habitName}
          </div>
          <div className="mt-0.5 text-xs capitalize text-faint">{monthLabel(challenge.month)}</div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className="rounded-full border px-2 py-0.5 text-xs font-medium"
            style={{ color, borderColor: `${color}55`, background: `${color}1A` }}
          >
            {STATUS_LABEL[progress.status]}
          </span>
          {/* Même principe que le crayon de l'accueil : glyphe de 14 px, zone de
              40. Ce bouton-ci reste isolé, donc l'exception d'espacement du
              critère 2.5.8 le couvrait déjà — mais viser 24 px quand on peut en
              donner 40 sur une action destructive n'aurait pas de sens. */}
          <button
            onClick={() => setConfirmDelete(true)}
            aria-label="Supprimer le défi"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-faint hover:text-muted"
          >
            <Icon name="trash" size={14} stroke={1.7} />
          </button>
          {confirmDelete && (
            <ConfirmDialog
              title="Supprimer ce défi ?"
              message={`« ${challenge.targetDays} jours de ${habitName} » (${monthLabel(challenge.month)}) sera définitivement supprimé. Tes check-ins, eux, ne sont pas touchés.`}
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
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-[#23262E]">
        <div className="h-full rounded-full" style={{ width: `${progress.pct}%`, background: color }} />
      </div>

      <div className="flex items-center justify-between text-xs text-faint">
        <span className="font-mono text-muted">
          {progress.done} / {progress.target} jours
        </span>
        {progress.status === 'ongoing' && <span>{progress.daysLeft} j restants dans le mois</span>}
      </div>
    </div>
  );
}

function ChallengeForm({ onClose }: { onClose: () => void }) {
  const habits = useActiveHabits();
  const today = useToday();
  const [habitId, setHabitId] = useState('');
  const [month, setMonth] = useState(() => currentMonth(today));
  const [targetDays, setTargetDays] = useState('20');

  const target = Number(targetDays);
  const valid = habitId !== '' && /^\d{4}-\d{2}$/.test(month) && Number.isInteger(target) && target >= 1 && target <= 31;

  async function handleCreate() {
    if (!valid) return;
    await createChallenge({ habitId, month, targetDays: target });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-8"
      onClick={onClose}
    >
      {/* Feuille remontante en plein écran, dialogue centré dès que le cadre flotte. */}
      <div
        className="w-full max-w-[420px] rounded-t-sheet border-t border-line bg-frame p-5 pb-8 sm:max-w-[460px] sm:rounded-sheet sm:border sm:pb-6 sm:shadow-[0_30px_80px_rgba(0,0,0,.6)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line sm:hidden" />
        <div className="mb-4 text-base font-medium text-ink">Nouveau défi mensuel</div>

        <FieldLabel htmlFor="challenge-habit" icon="target" color={FIELD_COLOR.tracking}>
          Habitude
        </FieldLabel>
        <select
          id="challenge-habit"
          value={habitId}
          onChange={(e) => setHabitId(e.target.value)}
          className="mb-3.5 w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-sm text-ink outline-none focus:border-accent"
        >
          <option value="">Choisir une habitude…</option>
          {(habits ?? []).map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>

        <div className="mb-4 flex gap-3">
          <div className="flex-1">
            <FieldLabel htmlFor="challenge-month" icon="calendar" color={FIELD_COLOR.schedule}>
              Mois
            </FieldLabel>
            <input
              id="challenge-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent [color-scheme:dark]"
            />
          </div>
          <div className="w-28 shrink-0">
            <FieldLabel htmlFor="challenge-days" icon="layers" color={FIELD_COLOR.organize}>
              Jours visés
            </FieldLabel>
            <input
              id="challenge-days"
              inputMode="numeric"
              value={targetDays}
              onChange={(e) => setTargetDays(e.target.value)}
              placeholder="20"
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
            />
          </div>
        </div>

        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl border border-line py-2.5 text-sm font-medium text-muted">
            Annuler
          </button>
          <button
            onClick={() => void handleCreate()}
            disabled={!valid}
            className="flex-1 rounded-xl bg-accent py-2.5 text-sm font-medium text-frame disabled:opacity-40"
          >
            Lancer le défi
          </button>
        </div>
      </div>
    </div>
  );
}

/** Cf. `Field` de HabitForm/GoalForm : même pastille colorée devant l'intitulé
 *  (cf. FIELD_COLOR), pour un champ à contrôle unique classique ici — pas
 *  besoin de la variante `role="group"`, ce formulaire n'a pas de groupe de
 *  boutons à nommer. */
function FieldLabel({
  htmlFor,
  icon,
  color,
  children,
}: {
  htmlFor: string;
  icon: IconName;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-center gap-1.5 text-xs text-faint">
      <span
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[6px]"
        style={{ background: tint(color), color }}
      >
        <Icon name={icon} size={10} stroke={2.4} />
      </span>
      {children}
    </label>
  );
}
