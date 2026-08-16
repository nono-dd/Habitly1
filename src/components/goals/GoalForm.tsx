import { useState } from 'react';
import type { Goal, GoalPriority, GoalTracking } from '../../db/types.ts';
import type { GoalDraft } from '../../hooks/useGoals.ts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { dayKey } from '../../lib/frequency.ts';
import { tint } from '../../lib/color.ts';
import {
  sanitizeText,
  HABIT_NAME_MAX_LENGTH,
  CATEGORY_MAX_LENGTH,
  MAX_QUANTITY_VALUE,
} from '../../lib/validation.ts';
import { UNIT_SUGGESTIONS, CATEGORY_SUGGESTIONS, FIELD_COLOR } from '../../constants/habitOptions.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

interface GoalFormProps {
  /** Objectif à éditer ; absent = création. */
  goal?: Goal;
  onSubmit: (draft: GoalDraft) => void | Promise<void>;
  onAbandon?: () => void | Promise<void>;
  onCancel: () => void;
}

const PRIORITIES: { value: GoalPriority; label: string }[] = [
  { value: 'low', label: 'Basse' },
  { value: 'medium', label: 'Moyenne' },
  { value: 'high', label: 'Haute' },
];

const TRACKING_LABEL: Record<GoalTracking['type'], string> = {
  MILESTONES: 'Étapes',
  QUANTITATIVE: 'Valeur chiffrée',
  QUALITATIVE: 'Habitude liée',
};

/** Écran plein page de création / édition d'un objectif, calqué sur `HabitForm.tsx`. */
export function GoalForm({ goal, onSubmit, onAbandon, onCancel }: GoalFormProps) {
  const [title, setTitle] = useState(goal?.title ?? '');
  const [titleTouched, setTitleTouched] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [description, setDescription] = useState(goal?.description ?? '');
  const [category, setCategory] = useState(goal?.category ?? '');
  const [startDate, setStartDate] = useState(goal?.startDate ?? dayKey(new Date()));
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '');
  const [priority, setPriority] = useState<GoalPriority>(goal?.priority ?? 'medium');
  const [trackingType, setTrackingType] = useState<GoalTracking['type']>(goal?.tracking.type ?? 'MILESTONES');

  const habits = useActiveHabits();
  const [habitId, setHabitId] = useState(goal?.tracking.type === 'QUALITATIVE' ? goal.tracking.habitId : '');
  const [unit, setUnit] = useState(goal?.tracking.type === 'QUANTITATIVE' ? goal.tracking.unit : '');
  const [startValue, setStartValue] = useState(
    goal?.tracking.type === 'QUANTITATIVE' ? String(goal.tracking.startValue) : '',
  );
  const [targetValue, setTargetValue] = useState(
    goal?.tracking.type === 'QUANTITATIVE' ? String(goal.tracking.targetValue) : '',
  );

  const trimmedTitle = sanitizeText(title, HABIT_NAME_MAX_LENGTH);
  const datesInvalid = !!startDate && !!targetDate && targetDate < startDate;

  const isQuantitative = trackingType === 'QUANTITATIVE';
  const isQualitative = trackingType === 'QUALITATIVE';
  const startNum = Number(startValue.replace(',', '.'));
  const targetNum = Number(targetValue.replace(',', '.'));
  // Contrairement à parseQuantity, 0 et le négatif sont légitimes ici (point de
  // départ d'un poids, d'une dette…) — on ne borne que la magnitude.
  const quantitativeInvalid =
    isQuantitative &&
    (unit.trim().length === 0 ||
      !Number.isFinite(startNum) ||
      !Number.isFinite(targetNum) ||
      Math.abs(startNum) > MAX_QUANTITY_VALUE ||
      Math.abs(targetNum) > MAX_QUANTITY_VALUE);
  const qualitativeInvalid = isQualitative && !habitId;

  const canSubmit =
    trimmedTitle.length > 0 &&
    !!startDate &&
    !!targetDate &&
    !datesInvalid &&
    !quantitativeInvalid &&
    !qualitativeInvalid;

  const titleMissing = titleTouched && trimmedTitle.length === 0;

  function handleSubmit() {
    // Cf. HabitForm : bouton actif, validation au clic — un bouton grisé ne dit
    // pas ce qui manque.
    if (!canSubmit) {
      setTitleTouched(true);
      document.getElementById('objectif-titre')?.focus();
      return;
    }
    const tracking: GoalTracking =
      trackingType === 'QUANTITATIVE'
        ? { type: 'QUANTITATIVE', unit: unit.trim(), startValue: startNum, targetValue: targetNum }
        : trackingType === 'QUALITATIVE'
          ? { type: 'QUALITATIVE', habitId }
          : { type: 'MILESTONES' };
    void onSubmit({
      title: trimmedTitle,
      description: description.trim(),
      category: sanitizeText(category, CATEGORY_MAX_LENGTH),
      startDate,
      targetDate,
      priority,
      tracking,
    });
  }

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line-soft bg-frame/85 px-3.5 py-4 backdrop-blur-xl">
        <button
          onClick={onCancel}
          aria-label="Retour"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="chevronLeft" size={22} stroke={1.8} />
        </button>
        <div className="text-[15px] font-medium text-ink">{goal ? 'Modifier l’objectif' : 'Nouvel objectif'}</div>
        <button
          onClick={handleSubmit}
          aria-disabled={!canSubmit}
          className={`px-2.5 py-2 text-[13px] font-semibold text-accent ${canSubmit ? '' : 'opacity-40'}`}
        >
          Enregistrer
        </button>
      </header>

      <div className="flex flex-col gap-[22px] px-5 pb-8 pt-[22px]">
        <Field label="Titre" htmlFor="objectif-titre" icon="user" color={FIELD_COLOR.identity}>
          <input
            id="objectif-titre"
            value={title}
            maxLength={HABIT_NAME_MAX_LENGTH}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => setTitleTouched(true)}
            placeholder="ex. Courir un semi-marathon"
            autoFocus
            aria-invalid={titleMissing}
            aria-describedby={titleMissing ? 'objectif-titre-erreur' : undefined}
            className={`w-full rounded-xl border bg-surface px-3.5 py-3 text-[15px] text-ink outline-none placeholder:text-faint ${
              titleMissing ? 'border-[#E0709A]' : 'border-line focus:border-accent'
            }`}
          />
          <div className="mt-1.5 flex items-center justify-between">
            {titleMissing ? (
              <p id="objectif-titre-erreur" role="alert" className="text-xs text-[#E0709A]">
                Donne un titre à ton objectif.
              </p>
            ) : (
              <span />
            )}
            <span className="font-mono text-[10.5px] text-faint">
              {title.length}/{HABIT_NAME_MAX_LENGTH}
            </span>
          </div>
        </Field>

        <Section title="Détails">
          <Field label="Description" icon="sparkles" color={FIELD_COLOR.appearance}>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optionnel"
              rows={2}
              className="w-full resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
            />
          </Field>

          <Field label="Catégorie" icon="layers" color={FIELD_COLOR.organize}>
            <input
              value={category}
              maxLength={CATEGORY_MAX_LENGTH}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="ex. Santé, Finance, Sport"
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CATEGORY_SUGGESTIONS.map((c) => (
                <Chip
                  key={c}
                  small
                  label={c}
                  active={category.trim() === c}
                  onClick={() => setCategory(category.trim() === c ? '' : c)}
                />
              ))}
            </div>
          </Field>
        </Section>

        <Section title="Planification">
          <Field label="Dates" icon="calendar" color={FIELD_COLOR.schedule}>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="mb-1.5 block text-xs text-faint" htmlFor="goal-start-date">
                  Début
                </label>
                <input
                  id="goal-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1.5 block text-xs text-faint" htmlFor="goal-target-date">
                  Date cible
                </label>
                <input
                  id="goal-target-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent"
                />
              </div>
            </div>
            {datesInvalid && (
              <p className="mt-2 text-xs text-[#E0709A]">La date cible doit être après la date de début.</p>
            )}
          </Field>

          <Field label="Priorité" icon="target" color={FIELD_COLOR.tracking}>
            <div className="flex gap-2">
              {PRIORITIES.map((p) => (
                <Chip key={p.value} label={p.label} active={priority === p.value} onClick={() => setPriority(p.value)} />
              ))}
            </div>
          </Field>
        </Section>

        <Section title="Suivi">
        <Field label="Type de suivi" icon="target" color={FIELD_COLOR.tracking}>
          {goal ? (
            <div className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-muted">
              {TRACKING_LABEL[trackingType]}{' '}
              <span className="text-faint">(fixé à la création)</span>
            </div>
          ) : (
            <div className="flex rounded-xl border border-line bg-surface p-[3px]">
              <SegItem
                label="Étapes"
                active={trackingType === 'MILESTONES'}
                onClick={() => setTrackingType('MILESTONES')}
              />
              <SegItem
                label="Valeur chiffrée"
                active={trackingType === 'QUANTITATIVE'}
                onClick={() => setTrackingType('QUANTITATIVE')}
              />
              <SegItem
                label="Habitude liée"
                active={trackingType === 'QUALITATIVE'}
                onClick={() => setTrackingType('QUALITATIVE')}
              />
            </div>
          )}

          {trackingType === 'MILESTONES' && (
            <p className="mt-3 text-xs text-faint">
              Les jalons se gèrent depuis la fiche objectif, une fois créé.
            </p>
          )}

          {isQuantitative && (
            <div className="mt-3.5 flex flex-col gap-3.5">
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="mb-1.5 block text-xs text-faint" htmlFor="goal-start-value">
                    Valeur de départ
                  </label>
                  <input
                    id="goal-start-value"
                    inputMode="decimal"
                    value={startValue}
                    onChange={(e) => setStartValue(e.target.value)}
                    placeholder="80"
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
                  />
                </div>
                <div className="flex-1">
                  <label className="mb-1.5 block text-xs text-faint" htmlFor="goal-target-value">
                    Valeur cible
                  </label>
                  <input
                    id="goal-target-value"
                    inputMode="decimal"
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    placeholder="70"
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs text-faint" htmlFor="goal-unit">
                  Unité
                </label>
                <input
                  id="goal-unit"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="ex. kg, €, km"
                  className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {UNIT_SUGGESTIONS.map((u) => (
                    <Chip key={u} label={u} active={unit.trim() === u} onClick={() => setUnit(u)} small />
                  ))}
                </div>
              </div>
              {quantitativeInvalid && (
                <p className="text-xs text-[#E0709A]">Indique une unité et des valeurs de départ/cible.</p>
              )}
            </div>
          )}

          {isQualitative && (
            <div className="mt-3.5 flex flex-col gap-2">
              {(habits ?? []).length === 0 ? (
                <p className="text-xs text-faint">Aucune habitude active à lier — crée-en une d’abord.</p>
              ) : (
                (habits ?? []).map((h) => {
                  const selected = h.id === habitId;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setHabitId(h.id)}
                      aria-pressed={selected}
                      className="flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors"
                      style={{
                        borderColor: selected ? 'var(--color-accent)' : 'var(--color-line)',
                        background: selected ? 'rgba(124,139,255,0.08)' : 'var(--color-surface)',
                      }}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: tint(h.color), color: h.color }}
                      >
                        <Icon name={h.icon} size={16} />
                      </span>
                      <span className="text-sm text-ink">{h.name}</span>
                    </button>
                  );
                })
              )}
              {qualitativeInvalid && <p className="mt-1 text-xs text-[#E0709A]">Sélectionne une habitude.</p>}
            </div>
          )}
        </Field>
        </Section>

        {goal && onAbandon && goal.status === 'active' && (
          <button
            onClick={() => setConfirmAbandon(true)}
            className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-line py-3 text-sm font-medium text-muted hover:text-ink"
          >
            <Icon name="archive" size={16} />
            Abandonner l’objectif
          </button>
        )}
      </div>

      {confirmAbandon && goal && onAbandon && (
        <ConfirmDialog
          title={`Abandonner « ${goal.title} » ?`}
          message="L’objectif passe en abandonné et quitte la liste des objectifs actifs. Ses étapes et relevés restent consultables dans la section des objectifs terminés."
          confirmLabel="Abandonner"
          onConfirm={() => {
            setConfirmAbandon(false);
            void onAbandon();
          }}
          onCancel={() => setConfirmAbandon(false)}
        />
      )}
    </div>
  );
}

/** Cf. `Field` de HabitForm : vrai `<label>` pour un contrôle unique, groupe
 *  nommé pour un ensemble de boutons. `icon`/`color` : pastille de catégorie
 *  (cf. FIELD_COLOR), optionnelle. */
function Field({
  label,
  htmlFor,
  icon,
  color,
  children,
}: {
  label: string;
  htmlFor?: string;
  icon?: IconName;
  color?: string;
  children: React.ReactNode;
}) {
  const style = 'mb-2.5 flex items-center gap-2 text-[12.5px] font-semibold text-muted';
  const labelContent = (
    <>
      {icon && color && (
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[7px]"
          style={{ background: tint(color), color }}
        >
          <Icon name={icon} size={12} stroke={2.2} />
        </span>
      )}
      {label}
    </>
  );
  if (htmlFor) {
    return (
      <div>
        <label htmlFor={htmlFor} className={style}>
          {labelContent}
        </label>
        {children}
      </div>
    );
  }
  const id = `groupe-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div role="group" aria-labelledby={id}>
      <div id={id} className={style}>
        {labelContent}
      </div>
      {children}
    </div>
  );
}

/** Cf. `Section` de HabitForm : encart bordé qui regroupe des champs apparentés. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-[18px] border border-line bg-surface p-4">
      <div className="mb-[18px] font-mono text-[11px] uppercase tracking-[0.14em] text-faint">
        {title}
      </div>
      <div className="flex flex-col gap-[18px]">{children}</div>
    </div>
  );
}

function SegItem({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex-1 rounded-[9px] py-2.5 text-center text-[13px] font-medium transition-colors ${
        active ? 'bg-accent text-frame' : 'text-muted'
      }`}
    >
      {label}
    </button>
  );
}

function Chip({
  label,
  active,
  onClick,
  small,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border font-medium transition-colors ${small ? 'px-3 py-1 text-xs' : 'flex-1 px-3 py-2 text-sm'} ${
        active ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  );
}
