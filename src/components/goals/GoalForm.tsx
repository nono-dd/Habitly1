import { useMemo, useRef, useState } from 'react';
import { addMonths, addYears, format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { ChecklistItem, Goal, GoalPriority, GoalTracking } from '../../db/types.ts';
import type { GoalDraft } from '../../hooks/useGoals.ts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { useFormCheck, type Problems } from '../../hooks/useFormCheck.ts';
import { leave, useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { dayKey } from '../../lib/frequency.ts';
import { feedFactor } from '../../lib/goals.ts';
import { parseGoalPhrase, type GoalFound, type GoalPhrase } from '../../lib/goalPhrase.ts';
import { formatNumber } from '../../lib/tracking.ts';
import {
  sanitizeText,
  HABIT_NAME_MAX_LENGTH,
  CATEGORY_MAX_LENGTH,
  MAX_QUANTITY_VALUE,
  parseSignedNumber,
} from '../../lib/validation.ts';
import { CATEGORY_SUGGESTIONS } from '../../constants/habitOptions.ts';
import {
  OTHER_GOAL_UNITS,
  goalMeasures,
  measureLabel,
  unitName,
  type GoalMeasure,
} from '../../constants/measures.ts';
import { onEnterInField } from '../ui/a11y.ts';
import { HabitPicker } from '../ui/HabitPicker.tsx';
import { Icon } from '../ui/Icon.tsx';
import {
  BackHeader,
  Chip,
  Field,
  FieldError,
  FormActions,
  Segmented,
  inputClass,
  pageWidth,
  secondaryButton,
} from '../ui/kit.tsx';
import { NumberInput } from '../ui/NumberInput.tsx';
import { Setting } from '../ui/Setting.tsx';
import { StepFields } from '../ui/StepFields.tsx';

const PHRASE_MAX_LENGTH = 140;

type Mode = GoalTracking['type'];

const PRIORITIES: { value: GoalPriority; label: string }[] = [
  { value: 'low', label: 'Basse' },
  { value: 'medium', label: 'Moyenne' },
  { value: 'high', label: 'Haute' },
];

/** Montrent d'un coup d'œil ce qu'une phrase peut dire. */
const EXAMPLES = [
  'Lire 12 livres en un an',
  'Perdre 5 kg avant l’été',
  'Économiser 1 000 € en 6 mois',
  'Courir un semi-marathon en mai',
];

/** Échéance d'un objectif dont la phrase n'en donne pas : visible, à un geste près. */
const DEFAULT_MONTHS = 3;

const typed = (n: number) => String(n).replace('.', ',');

const newStep = (): ChecklistItem => ({ id: crypto.randomUUID(), label: '' });

/** Réglages faits à la main : ils priment sur la phrase. */
interface Manual {
  targetDate?: string;
  mode?: Mode;
  start?: string;
  target?: string;
  unit?: string;
  /** « Autre » : l'unité s'écrit à la main. */
  other?: boolean;
}

/** Les lignes de réglage ; une seule s'ouvre à la fois. */
type Section = GoalFound['kind'] | 'priority' | 'more';

interface GoalFormProps {
  parent?: string;
  /** Objectif à éditer ; absent = création. */
  goal?: Goal;
  /** `steps` : intitulés des premières étapes, toujours vide en édition. */
  onSubmit: (draft: GoalDraft, steps: string[]) => void | Promise<void>;
  onAbandon?: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Création et édition d'un objectif, sur le modèle de `HabitForm` : un titre suffit,
 * le reste a déjà une valeur, sur une ligne qu'on n'ouvre que pour la changer. En
 * création ce champ est une PHRASE (cf. `lib/goalPhrase`) qui remplit l'échéance et
 * le chiffre à atteindre ; en édition, il redevient un simple titre.
 */
export function GoalForm({ goal, onSubmit, onAbandon, onCancel, parent = 'Objectifs' }: GoalFormProps) {
  const [now] = useState(() => new Date());
  const [text, setText] = useState(goal?.title ?? '');
  const [ignored, setIgnored] = useState<string[]>([]);
  const [manual, setManual] = useState<Manual>({});
  const [steps, setSteps] = useState(() => [newStep(), newStep()]);
  const [habitId, setHabitId] = useState(goal?.tracking.type === 'QUALITATIVE' ? goal.tracking.habitId ?? '' : '');
  const [feederId, setFeederId] = useState(
    (goal?.tracking.type === 'QUANTITATIVE' && goal.tracking.habitId) || '',
  );
  const [description, setDescription] = useState(goal?.description ?? '');
  const [category, setCategory] = useState(goal?.category ?? '');
  const [startDate, setStartDate] = useState(goal?.startDate ?? dayKey(now));
  const [priority, setPriority] = useState<GoalPriority>(goal?.priority ?? 'medium');
  const [open, setOpen] = useState<Section | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const habits = useActiveHabits();

  const phrase: GoalPhrase = useMemo(
    () => (goal ? { title: text, found: [] } : parseGoalPhrase(text, now, ignored)),
    [goal, text, now, ignored],
  );
  const title = sanitizeText(phrase.title, HABIT_NAME_MAX_LENGTH);
  const saved = goal?.tracking.type === 'QUANTITATIVE' ? goal.tracking : undefined;
  const amount = phrase.amount;

  const targetDate =
    manual.targetDate ?? phrase.targetDate ?? goal?.targetDate ?? dayKey(addMonths(now, DEFAULT_MONTHS));
  const mode: Mode = manual.mode ?? goal?.tracking.type ?? (amount ? 'QUANTITATIVE' : 'MILESTONES');

  const known = (value: number | undefined) => (value === undefined ? undefined : typed(value));
  const start = manual.start ?? known(amount?.start ?? saved?.startValue) ?? '';
  const startValue = parseSignedNumber(start);
  // « Perdre 5 kg » : la cible se calcule dès que le départ est connu.
  const fromDelta =
    amount?.delta !== undefined && startValue !== null
      ? Math.round((startValue + amount.delta) * 100) / 100
      : undefined;
  const target = manual.target ?? known(amount?.target ?? fromDelta ?? saved?.targetValue) ?? '';
  const targetValue = parseSignedNumber(target);
  const unit = manual.unit ?? amount?.unit ?? saved?.unit ?? '';

  /** Unité dite par la phrase, ou déjà enregistrée. */
  const initialUnit = amount?.unit ?? saved?.unit;
  const units: GoalMeasure[] = [...goalMeasures(title)];
  for (const u of [initialUnit, manual.other ? undefined : unit])
    if (u && !units.some((m) => m.unit === u)) units.push({ unit: u });

  const habit = habits?.find((h) => h.id === habitId);
  /** Habitudes qui comptent la même chose : leurs quantités peuvent s'ajouter seules. */
  const feeders = (habits ?? []).filter((h) => feedFactor(h, unit) !== null);
  const feeder = feeders.find((h) => h.id === feederId);
  const filledSteps = steps
    .map((s) => sanitizeText(s.label, HABIT_NAME_MAX_LENGTH))
    .filter((label) => label.length > 0);

  /** Tout ce qui serait perdu en quittant, comparé à l'ouverture : revenir à la valeur de
   *  départ, c'est n'avoir rien changé. */
  const entered = JSON.stringify([
    text.trim(), targetDate, mode, start, target, unit, filledSteps, habitId, feederId,
    description.trim(), category.trim(), startDate, priority,
  ]);
  const [atOpening] = useState(entered);
  useUnsavedGuard(entered !== atOpening);

  /* ── Validation ── */
  const isNumber = mode === 'QUANTITATIVE';
  // Cible à calculer depuis le départ : c'est lui seul qui manque.
  const targetWillFollow = startValue === null && amount?.delta !== undefined && manual.target === undefined;
  const beforeStart = targetDate !== '' && targetDate < startDate;
  const problems: Problems = {
    'objectif-titre': title.length === 0 && 'Donne un titre à ton objectif.',
    'objectif-echeance': !targetDate
      ? 'Choisis une date.'
      : beforeStart &&
        `Choisis une date après le début (${format(parseISO(startDate), 'd MMMM yyyy', { locale: fr })}).`,
    'objectif-unite': isNumber && unit.trim().length === 0 && 'Indique ce que tu comptes : kg, €, livres…',
    'objectif-depart':
      isNumber &&
      startValue === null &&
      `Indique d’où tu pars, avec un nombre de ${formatNumber(MAX_QUANTITY_VALUE)} au plus.`,
    'objectif-cible':
      isNumber && targetValue === null && !targetWillFollow
        ? `Indique le nombre que tu vises, ${formatNumber(MAX_QUANTITY_VALUE)} au plus.`
        : // Un objectif déjà enregistré ainsi doit rester modifiable.
          !goal &&
          isNumber &&
          startValue !== null &&
          startValue === targetValue &&
          'Tu vises déjà ton point de départ : change l’un des deux.',
    'objectif-habitude': mode === 'QUALITATIVE' && !habitId && 'Choisis l’habitude à suivre.',
    'objectif-debut': !startDate && 'Choisis une date de début.',
  };
  const hasMeasureError = ['objectif-unite', 'objectif-depart', 'objectif-cible', 'objectif-habitude'].some(
    (id) => problems[id],
  );
  const form = useFormCheck(problems, (id) => {
    if (id !== 'objectif-titre')
      setOpen(id === 'objectif-echeance' ? 'date' : id === 'objectif-debut' ? 'more' : 'amount');
  });

  const set = (change: Partial<Manual>) => setManual((prev) => ({ ...prev, ...change }));

  function handleText(next: string) {
    setText(next);
    if (goal) return;
    if (next.trim() === '') {
      setIgnored([]);
      return;
    }
    // Un réglage qu'on vient d'ÉCRIRE l'emporte sur un réglage fait plus tôt à la main.
    const before = new Set(phrase.found.map((f) => f.words));
    const fresh = parseGoalPhrase(next, now, ignored).found.filter((f) => !before.has(f.words));
    if (fresh.length === 0) return;
    setManual((prev) => {
      const kept = { ...prev };
      for (const f of fresh) {
        if (f.kind === 'date') delete kept.targetDate;
        else for (const k of ['mode', 'start', 'target', 'unit', 'other'] as const) delete kept[k];
      }
      return kept;
    });
  }

  function pickUnit({ unit: next, fromZero }: GoalMeasure) {
    setManual((prev) => {
      const { start: _start, target: _target, unit: _unit, other: _other, ...rest } = prev;
      // Revenir à l'unité de la phrase, c'est retrouver ses chiffres.
      if (next === initialUnit) return { ...rest, mode: 'QUANTITATIVE' };
      return {
        ...rest,
        mode: 'QUANTITATIVE',
        unit: next,
        // Le zéro d'une autre unité ne vaut pas pour un poids.
        start: fromZero ? '0' : initialUnit || prev.start === '0' ? '' : (prev.start ?? ''),
        target: initialUnit ? '' : (prev.target ?? ''),
      };
    });
  }

  function pickExample(example: string) {
    handleText(example);
    // L'exemple touché disparaît : sans cela, le focus se perdrait avec lui.
    titleRef.current?.focus();
  }

  const handleSubmit = () => form.submit(save);

  async function save() {
    // Archivée, l'habitude déjà liée n'est plus proposée : la retirer d'office effacerait
    // ce qu'elle a apporté.
    const archivedFeeder = saved?.habitId === feederId && !habits?.some((h) => h.id === feederId);
    const feed =
      feeder?.tracking.type === 'QUANTITY'
        ? { habitId: feeder.id, habitUnit: feeder.tracking.unit }
        : saved?.habitId && archivedFeeder
          ? { habitId: saved.habitId, ...(saved.habitUnit ? { habitUnit: saved.habitUnit } : {}) }
          : {};
    const tracking: GoalTracking =
      mode === 'QUANTITATIVE'
        ? { type: mode, unit: unit.trim(), startValue: startValue!, targetValue: targetValue!, ...feed }
        : mode === 'QUALITATIVE'
          ? { type: mode, habitId }
          : { type: mode };
    await onSubmit(
      {
        title,
        description: description.trim(),
        category: sanitizeText(category, CATEGORY_MAX_LENGTH),
        startDate,
        targetDate,
        priority,
        tracking,
      },
      !goal && mode === 'MILESTONES' ? filledSteps : [],
    );
  }

  /** Ce que la phrase règle vraiment : un réglage repris à la main n'en vient plus. */
  const isUsed = (f: GoalFound) =>
    f.kind === 'date'
      ? manual.targetDate === undefined
      : isNumber && manual.target === undefined && manual.unit === undefined;

  const dates = [
    { label: '1 mois', value: dayKey(addMonths(now, 1)) },
    { label: '3 mois', value: dayKey(addMonths(now, 3)) },
    { label: '6 mois', value: dayKey(addMonths(now, 6)) },
    { label: '1 an', value: dayKey(addYears(now, 1)) },
  ];

  const measure =
    mode === 'QUANTITATIVE'
      ? `De ${formatNumber(startValue ?? 0)} à ${formatNumber(targetValue ?? 0)} ${unit.trim()}${feeder ? `, avec ${feeder.name}` : ''}`
      : mode === 'QUALITATIVE'
        ? (habit?.name ?? 'Une habitude')
        : !goal && filledSteps.length > 0
          ? `${filledSteps.length} étape${filledSteps.length > 1 ? 's' : ''}`
          : 'Des étapes';

  /** Commun à toutes les lignes, comme dans `HabitForm`. */
  const section = (kind: Section) => ({
    open: open === kind,
    onToggle: () => setOpen(open === kind ? null : kind),
    words: phrase.found.filter((f) => f.kind === kind && isUsed(f)).map((f) => f.words),
    onKeepWords: (words: string[]) => setIgnored((prev) => [...prev, ...words]),
    wordsGoTo: 'titre',
  });

  return (
    <div>
      <BackHeader title={goal ? "Modifier l'objectif" : 'Nouvel objectif'} parent={parent} onBack={onCancel} />

      <div className={`${pageWidth} pb-6 pt-2 md:pt-8`}>
        <div
          className="mx-auto flex max-w-[640px] flex-col gap-5"
          onKeyDown={onEnterInField(() => void handleSubmit())}
        >
          <Field
            label={goal ? 'Titre' : 'Que veux-tu atteindre ?'}
            htmlFor="objectif-titre"
            error={form.error('objectif-titre')}
          >
            <input
              ref={titleRef}
              {...form.field('objectif-titre')}
              value={text}
              maxLength={goal ? HABIT_NAME_MAX_LENGTH : PHRASE_MAX_LENGTH}
              onChange={(e) => handleText(e.target.value)}
              placeholder="ex. Lire 12 livres en un an"
              autoComplete="off"
              autoFocus={!goal}
              className={`${inputClass} md:py-3 md:text-lg`}
            />
            {phrase.rhythm && mode !== 'QUALITATIVE' && (
              <p aria-live="polite" className="mt-2 text-sm text-ink">
                « {phrase.rhythm} » est un rythme : il se suit avec une habitude.{' '}
                {habits?.length === 0
                  ? 'Crée-la d’abord sur l’accueil, tu pourras ensuite la lier à un objectif.'
                  : 'Dans « Mesure », choisis « Avec une habitude » pour la lier à cet objectif.'}
              </p>
            )}
          </Field>

          {!goal && text.trim() === '' && (
            <div role="group" aria-label="Exemples" className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((example) => (
                <Chip key={example} label={example} active={false} onClick={() => pickExample(example)} />
              ))}
            </div>
          )}

          {(title || goal) && (
            <section className="min-w-0 overflow-hidden rounded-card bg-surface">
              <div className="flex min-h-[76px] items-center gap-3.5 px-4 py-3 sm:px-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-chip bg-ink text-frame">
                  <Icon name="target" size={23} stroke={1.9} />
                </span>
                <div
                  data-testid="objectif-apercu"
                  className="line-clamp-2 min-w-0 break-words text-lg font-extrabold leading-tight tracking-tight text-ink"
                >
                  {title}
                </div>
              </div>

              <Setting
                label="Échéance"
                value={!problems['objectif-echeance'] && format(parseISO(targetDate), 'd MMMM yyyy', { locale: fr })}
                {...section('date')}
              >
                <input
                  {...form.field('objectif-echeance')}
                  aria-label="Date d’échéance"
                  type="date"
                  value={targetDate}
                  onChange={(e) => set({ targetDate: e.target.value })}
                  className={inputClass}
                />
                {!goal && (
                  <div role="group" aria-label="Dans combien de temps" className="mt-2 flex flex-wrap gap-1.5">
                    {dates.map((d) => (
                      <Chip
                        key={d.label}
                        label={d.label}
                        active={targetDate === d.value}
                        onClick={() => set({ targetDate: d.value })}
                      />
                    ))}
                  </div>
                )}
                {/* Dit tout de suite : les deux dates peuvent se croiser sans qu'on le voie. */}
                {(beforeStart || form.error('objectif-echeance')) && (
                  <FieldError id="objectif-echeance-erreur">{problems['objectif-echeance']}</FieldError>
                )}
              </Setting>

              <Setting
                label="Mesure"
                value={!hasMeasureError && measure}
                // Dit même replié : sans lui, « Perdre 5 kg » ne peut pas se suivre.
                note={
                  isNumber && amount && start.trim() === ''
                    ? `Il manque ton point de départ${
                        amount.delta !== undefined ? ' : ce que tu vises se calculera tout seul.' : '.'
                      }`
                    : ''
                }
                {...section('amount')}
              >
                {/* Des réponses plutôt que des types de suivi, comme pour une habitude. */}
                {goal && !isNumber ? (
                  <p className="text-base text-ink">
                    {mode === 'MILESTONES' ? 'En étapes' : 'Avec une habitude'}{' '}
                    <span className="text-muted">(fixé à la création)</span>
                  </p>
                ) : (
                  <div role="group" aria-label="Façon de mesurer" className="flex flex-wrap gap-1.5">
                    {units.map((m) => (
                      <Chip
                        key={m.unit}
                        label={measureLabel(m.unit)}
                        active={isNumber && !manual.other && unit === m.unit}
                        onClick={() => pickUnit(m)}
                      />
                    ))}
                    {!goal && (
                      <>
                        <Chip
                          label="En étapes"
                          active={mode === 'MILESTONES'}
                          onClick={() => set({ mode: 'MILESTONES', other: false })}
                        />
                        <Chip
                          label="Avec une habitude"
                          active={mode === 'QUALITATIVE'}
                          onClick={() => set({ mode: 'QUALITATIVE', other: false })}
                        />
                      </>
                    )}
                    <Chip
                      label="Autre"
                      active={isNumber && manual.other === true}
                      onClick={() => {
                        if (!manual.other) set({ mode: 'QUANTITATIVE', unit: '', other: true });
                      }}
                    />
                  </div>
                )}

                {isNumber && manual.other && (
                  <div className="mt-4">
                    <Field label="Tu comptes quoi ?" htmlFor="objectif-unite" error={form.error('objectif-unite')}>
                      <input
                        {...form.field('objectif-unite')}
                        value={unit}
                        onChange={(e) => set({ unit: e.target.value })}
                        placeholder="ex. chansons"
                        className={inputClass}
                      />
                    </Field>
                    <div role="group" aria-label="Unités courantes" className="mt-2 flex flex-wrap gap-1.5">
                      {OTHER_GOAL_UNITS.filter((u) => !units.some((m) => m.unit === u)).map((u) => (
                        <Chip key={u} label={u} active={false} onClick={() => pickUnit({ unit: u })} />
                      ))}
                    </div>
                  </div>
                )}

                {mode === 'MILESTONES' && !goal && (
                  <div className="mt-3 flex flex-col gap-2">
                    <p className="text-sm text-muted">
                      Facultatif : tu pourras en ajouter à tout moment depuis l’objectif.
                    </p>
                    <StepFields
                      items={steps}
                      onChange={setSteps}
                      onAdd={() => setSteps((prev) => [...prev, newStep()])}
                      idPrefix="objectif-etape"
                    />
                  </div>
                )}

                {isNumber && (
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <Field label="Tu pars de" htmlFor="objectif-depart" error={form.error('objectif-depart')}>
                      <NumberInput
                        {...form.field('objectif-depart')}
                        value={start}
                        onChange={(next) => set({ start: next })}
                        unit={unitName(unit.trim())}
                      />
                    </Field>
                    <Field label="Tu vises" htmlFor="objectif-cible" error={form.error('objectif-cible')}>
                      <NumberInput
                        {...form.field('objectif-cible')}
                        value={target}
                        onChange={(next) => set({ target: next })}
                        unit={unitName(unit.trim())}
                      />
                    </Field>
                  </div>
                )}

                {isNumber && feeders.length > 0 && (
                  <div className="mt-4">
                    <Field label="Avancer avec une habitude" optional htmlFor="objectif-source">
                      <HabitPicker
                        id="objectif-source"
                        habits={feeders}
                        value={feeder?.id ?? ''}
                        onChange={setFeederId}
                        none="Non, je note moi-même"
                      />
                      {feeder && (
                        <p className="mt-2 text-sm text-muted">
                          Ce que tu notes sur « {feeder.name} » s’ajoutera ici, à partir du{' '}
                          {startDate ? format(parseISO(startDate), 'd MMMM', { locale: fr }) : 'début'}.
                        </p>
                      )}
                    </Field>
                  </div>
                )}

                {mode === 'QUALITATIVE' && (
                  <div className="mt-3 flex flex-col gap-2">
                    {habits?.length === 0 ? (
                      <p className="text-sm text-muted">
                        Tu n’as pas encore d’habitude à lier. Crée-la d’abord sur l’accueil.
                      </p>
                    ) : (
                      <>
                        <p className="text-sm text-muted">
                          L’objectif avance avec ta régularité sur cette habitude.
                        </p>
                        <HabitPicker
                          id="objectif-habitude"
                          habits={habits ?? []}
                          value={habitId}
                          onChange={setHabitId}
                        />
                      </>
                    )}
                    {form.error('objectif-habitude') && habits?.length !== 0 && (
                      <FieldError>{form.error('objectif-habitude')}</FieldError>
                    )}
                  </div>
                )}
              </Setting>

              <Setting
                label="Priorité"
                value={PRIORITIES.find((p) => p.value === priority)!.label}
                {...section('priority')}
              >
                <Segmented options={PRIORITIES} value={priority} onChange={setPriority} />
              </Setting>

              <Setting
                label="Description, début, catégorie"
                value={!problems['objectif-debut'] && category.trim()}
                {...section('more')}
              >
                <div className="flex flex-col gap-5">
                  <Field label="Description" optional htmlFor="objectif-description">
                    <textarea
                      id="objectif-description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Pourquoi cet objectif compte pour toi"
                      rows={2}
                      className={`${inputClass} resize-none`}
                    />
                  </Field>

                  <Field label="Début" htmlFor="objectif-debut" error={form.error('objectif-debut')}>
                    <input
                      {...form.field('objectif-debut')}
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Catégorie" optional htmlFor="objectif-categorie">
                    <input
                      id="objectif-categorie"
                      value={category}
                      maxLength={CATEGORY_MAX_LENGTH}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="ex. Santé, Finances, Sport"
                      className={inputClass}
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {CATEGORY_SUGGESTIONS.map((c) => (
                        <Chip
                          key={c}
                          label={c}
                          active={category.trim() === c}
                          onClick={() => setCategory(category.trim() === c ? '' : c)}
                        />
                      ))}
                    </div>
                  </Field>
                </div>
              </Setting>
            </section>
          )}

          {goal && onAbandon && goal.status === 'active' && (
            // Sans confirmation : le message d'arrivée permet de revenir en arrière.
            <button onClick={() => leave(() => void onAbandon())} className={secondaryButton}>
              <Icon name="archive" size={16} />
              Abandonner l’objectif
            </button>
          )}
        </div>
      </div>

      <FormActions
        label={goal ? 'Enregistrer' : 'Créer l’objectif'}
        onSubmit={() => void handleSubmit()}
        onCancel={onCancel}
      />
    </div>
  );
}
