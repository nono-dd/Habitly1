import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { addMonths, addYears, format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { ChecklistItem, Goal, GoalPriority, GoalTracking } from '../../db/types.ts';
import type { GoalDraft } from '../../hooks/useGoals.ts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { dayKey } from '../../lib/frequency.ts';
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
import { focusField } from '../ui/a11y.ts';
import { Icon } from '../ui/Icon.tsx';
import {
  BackHeader,
  Chip,
  Field,
  FieldError,
  FormActions,
  HabitTile,
  Segmented,
  inputClass,
  pageWidth,
  secondaryButton,
} from '../ui/kit.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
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
export function GoalForm({ goal, onSubmit, onAbandon, onCancel }: GoalFormProps) {
  const [now] = useState(() => new Date());
  const [text, setText] = useState(goal?.title ?? '');
  const [ignored, setIgnored] = useState<string[]>([]);
  const [manual, setManual] = useState<Manual>({});
  const [steps, setSteps] = useState(() => [newStep(), newStep()]);
  const [habitId, setHabitId] = useState(goal?.tracking.type === 'QUALITATIVE' ? goal.tracking.habitId : '');
  const [description, setDescription] = useState(goal?.description ?? '');
  const [category, setCategory] = useState(goal?.category ?? '');
  const [startDate, setStartDate] = useState(goal?.startDate ?? dayKey(now));
  const [priority, setPriority] = useState<GoalPriority>(goal?.priority ?? 'medium');
  const [tried, setTried] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [open, setOpen] = useState<Section | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  /** Envoi en cours : Entrée tapée deux fois créerait deux objectifs. */
  const sending = useRef(false);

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
  const filledSteps = steps
    .map((s) => sanitizeText(s.label, HABIT_NAME_MAX_LENGTH))
    .filter((label) => label.length > 0);

  /** Tout ce qui serait perdu en quittant, comparé à l'ouverture : revenir à la valeur de
   *  départ, c'est n'avoir rien changé. */
  const entered = JSON.stringify([
    text.trim(), targetDate, mode, start, target, unit, filledSteps, habitId,
    description.trim(), category.trim(), startDate, priority,
  ]);
  const [atOpening] = useState(entered);
  useUnsavedGuard(entered !== atOpening);

  /* ── Validation ── */
  const isNumber = mode === 'QUANTITATIVE';
  const errors = {
    title: title.length === 0,
    date: !targetDate || targetDate < startDate,
    startDate: !startDate,
    start: isNumber && startValue === null,
    // Cible à calculer depuis le départ : c'est lui seul qui manque.
    target:
      isNumber &&
      targetValue === null &&
      !(startValue === null && amount?.delta !== undefined && manual.target === undefined),
    // Un objectif déjà enregistré ainsi doit rester modifiable.
    same: !goal && isNumber && startValue !== null && startValue === targetValue,
    unit: isNumber && unit.trim().length === 0,
    habit: mode === 'QUALITATIVE' && !habitId,
  };
  const canSubmit = !Object.values(errors).some(Boolean);
  const hasMeasureError = errors.start || errors.target || errors.same || errors.unit || errors.habit;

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

  async function handleSubmit() {
    if (sending.current) return;
    // Bouton laissé actif : grisé, il ne dirait pas ce qui manque.
    if (!canSubmit) {
      // Ouverte tout de suite : un champ replié ne peut pas recevoir le focus.
      flushSync(() => {
        setTried(true);
        if (!errors.title) setOpen(errors.date ? 'date' : hasMeasureError ? 'amount' : 'more');
      });
      const id = errors.title
        ? 'objectif-titre'
        : errors.date
          ? 'objectif-echeance'
          : errors.unit
            ? 'objectif-unite'
            : errors.start
              ? 'objectif-depart'
              : errors.target || errors.same
                ? 'objectif-cible'
                : errors.habit
                  ? 'objectif-habitude-1'
                  : 'objectif-debut';
      focusField(id);
      return;
    }
    const tracking: GoalTracking =
      mode === 'QUANTITATIVE'
        ? { type: mode, unit: unit.trim(), startValue: startValue!, targetValue: targetValue! }
        : mode === 'QUALITATIVE'
          ? { type: mode, habitId }
          : { type: mode };
    sending.current = true;
    try {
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
    } finally {
      sending.current = false;
    }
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
      ? `De ${formatNumber(startValue ?? 0)} à ${formatNumber(targetValue ?? 0)} ${unit.trim()}`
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

  const invalid = (bad: boolean) => (tried && bad ? '!border-danger' : '');

  return (
    <div>
      <BackHeader title={goal ? 'Modifier l’objectif' : 'Nouvel objectif'} parent="Objectifs" onBack={onCancel} />

      <div className={`${pageWidth} pb-6 pt-2 md:pt-8`}>
        <div className="mx-auto flex max-w-2xl flex-col gap-5">
          <Field label={goal ? 'Titre' : 'Que veux-tu atteindre ?'} htmlFor="objectif-titre">
            <input
              ref={titleRef}
              id="objectif-titre"
              value={text}
              maxLength={goal ? HABIT_NAME_MAX_LENGTH : PHRASE_MAX_LENGTH}
              onChange={(e) => handleText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void handleSubmit();
              }}
              placeholder="ex. Lire 12 livres en un an"
              autoComplete="off"
              autoFocus={!goal}
              aria-invalid={tried && errors.title}
              aria-describedby={tried && errors.title ? 'objectif-titre-erreur' : undefined}
              className={`${inputClass} md:py-3 md:text-lg ${invalid(errors.title)}`}
            />
            {tried && errors.title && (
              <FieldError id="objectif-titre-erreur">Donne un titre à ton objectif.</FieldError>
            )}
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
                value={!errors.date && format(parseISO(targetDate), 'd MMMM yyyy', { locale: fr })}
                {...section('date')}
              >
                <input
                  id="objectif-echeance"
                  aria-label="Date d’échéance"
                  type="date"
                  value={targetDate}
                  onChange={(e) => set({ targetDate: e.target.value })}
                  aria-invalid={tried && errors.date}
                  className={`${inputClass} ${invalid(errors.date)}`}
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
                {targetDate && targetDate < startDate ? (
                  <FieldError>
                    Choisis une date après le début ({format(parseISO(startDate), 'd MMMM yyyy', { locale: fr })}).
                  </FieldError>
                ) : (
                  tried && errors.date && <FieldError>Choisis une date.</FieldError>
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
                    <label className="mb-1.5 block text-sm text-muted" htmlFor="objectif-unite">
                      Tu comptes quoi ?
                    </label>
                    <input
                      id="objectif-unite"
                      value={unit}
                      onChange={(e) => set({ unit: e.target.value })}
                      placeholder="ex. chansons"
                      aria-invalid={tried && errors.unit}
                      className={`${inputClass} ${invalid(errors.unit)}`}
                    />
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
                  <div className="mt-4 flex flex-col gap-3">
                    <div className="flex items-end gap-3">
                      <div className="min-w-0 flex-1">
                        <label className="mb-1.5 block text-sm text-muted" htmlFor="objectif-depart">
                          Tu pars de
                        </label>
                        <input
                          id="objectif-depart"
                          inputMode="decimal"
                          value={start}
                          onChange={(e) => set({ start: e.target.value })}
                          aria-invalid={tried && errors.start}
                          className={`${inputClass} ${invalid(errors.start)}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <label className="mb-1.5 block text-sm text-muted" htmlFor="objectif-cible">
                          Tu vises
                        </label>
                        <input
                          id="objectif-cible"
                          inputMode="decimal"
                          value={target}
                          onChange={(e) => set({ target: e.target.value })}
                          aria-invalid={tried && (errors.target || errors.same)}
                          className={`${inputClass} ${invalid(errors.target || errors.same)}`}
                        />
                      </div>
                      {unit.trim() && (
                        <span className="max-w-[35%] break-words pb-3.5 text-sm text-muted md:pb-3">
                          {unitName(unit.trim())}
                        </span>
                      )}
                    </div>
                    {tried && hasMeasureError && (
                      <FieldError>
                        {errors.unit
                          ? 'Indique ce que tu comptes : kg, €, livres…'
                          : errors.start
                            ? `Indique d’où tu pars, avec un nombre de ${formatNumber(MAX_QUANTITY_VALUE)} au plus.`
                            : errors.target
                              ? `Indique le nombre que tu vises, ${formatNumber(MAX_QUANTITY_VALUE)} au plus.`
                              : 'Tu vises déjà ton point de départ : change l’un des deux.'}
                      </FieldError>
                    )}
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
                        {(habits ?? []).map((h, index) => {
                          const selected = h.id === habitId;
                          return (
                            <button
                              key={h.id}
                              id={`objectif-habitude-${index + 1}`}
                              type="button"
                              onClick={() => setHabitId(h.id)}
                              aria-pressed={selected}
                              className={`flex min-h-14 items-center gap-3 rounded-chip px-3 py-2 text-left transition-colors ${
                                selected ? 'text-on-color' : 'bg-surface-2 text-ink'
                              }`}
                              style={selected ? { background: h.color } : undefined}
                            >
                              <HabitTile habit={h} size={36} />
                              <span className="min-w-0 text-base font-semibold">{h.name}</span>
                            </button>
                          );
                        })}
                      </>
                    )}
                    {tried && errors.habit && habits?.length !== 0 && <FieldError>Choisis l’habitude à suivre.</FieldError>}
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
                value={!errors.startDate && category.trim()}
                {...section('more')}
              >
                <div className="flex flex-col gap-5">
                  <Field label="Description" htmlFor="objectif-description">
                    <textarea
                      id="objectif-description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Pourquoi cet objectif compte pour toi"
                      rows={2}
                      className={`${inputClass} resize-none`}
                    />
                  </Field>

                  <Field label="Début" htmlFor="objectif-debut">
                    <input
                      id="objectif-debut"
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      aria-invalid={tried && errors.startDate}
                      className={`${inputClass} ${invalid(errors.startDate)}`}
                    />
                    {tried && errors.startDate && <FieldError>Choisis une date de début.</FieldError>}
                  </Field>

                  <Field label="Catégorie" htmlFor="objectif-categorie">
                    <input
                      id="objectif-categorie"
                      value={category}
                      maxLength={CATEGORY_MAX_LENGTH}
                      onChange={(e) => setCategory(e.target.value)}
                      placeholder="ex. Santé, Finance, Sport"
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
            <button onClick={() => setConfirmAbandon(true)} className={secondaryButton}>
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
        disabled={!canSubmit}
      />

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
