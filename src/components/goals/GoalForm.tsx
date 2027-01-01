import { useMemo, useRef, useState } from 'react';
import { addMonths, addYears, format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { ChecklistItem, Goal, GoalPriority, GoalTracking } from '../../db/types.ts';
import type { GoalDraft } from '../../hooks/useGoals.ts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { useBackLayer } from '../../hooks/useBackButton.ts';
import { useFormCheck, type Problems } from '../../hooks/useFormCheck.ts';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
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
import { categoryColor } from '../../constants/categoryColors.ts';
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
  FormActions,
  RadioList,
  Segmented,
  inputClass,
  linkButton,
  pageWidth,
} from '../ui/kit.tsx';
import { NumberInput } from '../ui/NumberInput.tsx';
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

const METHODS = [
  { value: 'QUANTITATIVE', label: 'Atteindre une valeur', hint: 'Comme 850 points ou 1 000 pages.' },
  { value: 'MILESTONES', label: 'Accomplir des étapes', hint: 'Une liste à terminer.' },
  { value: 'QUALITATIVE', label: 'Maintenir une régularité', hint: 'Avec une de tes habitudes.' },
] as const;

const QUESTION: Record<Mode, string> = {
  QUANTITATIVE: 'Quelle est ta cible ?',
  MILESTONES: 'Quelles sont les étapes ?',
  QUALITATIVE: 'Quelle habitude suivre ?',
};

interface GoalFormProps {
  /** Objectif à éditer ; absent = création. */
  goal?: Goal;
  /** `steps` : intitulés des premières étapes, toujours vide en édition. */
  onSubmit: (draft: GoalDraft, steps: string[]) => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Création et édition d'un objectif. La création tient en deux étapes : le nom et la
 * méthode, puis ce que la méthode demande. Le nom y est une PHRASE (cf. `lib/goalPhrase`)
 * qui remplit d'avance l'échéance et le chiffre à atteindre ; en édition, il redevient un
 * simple nom et tout est sur une page.
 */
export function GoalForm({ goal, onSubmit, onCancel }: GoalFormProps) {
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
  /** Création : 1, nom et méthode ; 2, le reste. L'édition montre tout. */
  const [step, setStep] = useState<1 | 2>(1);
  const [moreOpen, setMoreOpen] = useState(false);
  const naming = !goal && step === 1;
  useBackLayer(() => setStep(1), !goal && step === 2);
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
    'objectif-titre': title.length === 0 && 'Donne un nom à ton objectif.',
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
          (!saved || saved.startValue !== saved.targetValue) &&
          isNumber &&
          startValue !== null &&
          startValue === targetValue &&
          'La cible est déjà ta valeur de départ : change l’une des deux.',
    'objectif-habitude': mode === 'QUALITATIVE' && !habitId && 'Choisis l’habitude à suivre.',
    'objectif-debut': !startDate && 'Choisis une date de début.',
  };
  // À la première étape, seul le nom se juge : le reste n'est pas encore à l'écran.
  const form = useFormCheck(naming ? { 'objectif-titre': problems['objectif-titre']! } : problems, (id) => {
    if (id === 'objectif-debut') setStartOpen(true);
  });
  const [startOpen, setStartOpen] = useState(startDate !== dayKey(now));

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

  const handleSubmit = () => form.submit(naming ? () => setStep(2) : save);

  /** Sans unité connue, on la demande tout de suite. */
  const pickMethod = (next: Mode) => set({ mode: next, other: next === 'QUANTITATIVE' && unit === '' });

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

  /** Ce que la phrase a réglé, dit sous le nom : on peut rendre les mots au nom. */
  const understood = phrase.found.filter(isUsed).map((f) => ({
    // Le chiffre reste de toute façon dans le nom ; seule la date en sort.
    words: f.kind === 'date' ? f.words : null,
    key: f.words,
    text:
      f.kind === 'date'
        ? `Échéance : ${format(parseISO(targetDate), 'd MMMM yyyy', { locale: fr })}`
        : `Cible : ${targetValue === null ? 'à calculer depuis ton départ' : `${formatNumber(targetValue)} ${unit}`}`,
  }));

  const nameField = (
    <Field label="Nom de l’objectif" htmlFor="objectif-titre" error={form.error('objectif-titre')}>
      <input
        ref={titleRef}
        {...form.field('objectif-titre')}
        value={text}
        maxLength={goal ? HABIT_NAME_MAX_LENGTH : PHRASE_MAX_LENGTH}
        onChange={(e) => handleText(e.target.value)}
        autoComplete="off"
        autoFocus={!goal}
        data-premier-champ={goal ? undefined : ''}
        className={inputClass}
      />
      {phrase.rhythm && mode !== 'QUALITATIVE' && (
        <p aria-live="polite" className="mt-2 text-sm text-ink">
          « {phrase.rhythm} » est un rythme : il se suit avec une habitude.{' '}
          {habits?.length === 0
            ? 'Crée-la d’abord, tu pourras ensuite la lier à un objectif.'
            : 'Choisis « Maintenir une régularité » pour la lier à cet objectif.'}
        </p>
      )}
      {understood.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1" aria-label="Ce que dit le nom">
          {understood.map((u) => (
            <li key={u.key} className="flex flex-wrap items-center gap-x-3 text-base text-ink">
              {u.text}
              {u.words && (
                <button type="button" className={`${linkButton} text-sm`} onClick={() => setIgnored((prev) => [...prev, u.words!])}>
                  Garder « {u.words} » dans le nom
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Field>
  );

  return (
    <div>
      <BackHeader
        look="fermer"
        title={goal ? 'Modifier l’objectif' : naming ? 'Nouvel objectif' : QUESTION[mode]}
        {...(goal ? {} : { step: `${step} sur 2` })}
        subtitle={!goal && !naming ? title : undefined}
        onPrevious={!goal && !naming ? () => setStep(1) : undefined}
        onBack={onCancel}
      />

      <div className={`${pageWidth} pb-4 pt-6 md:pt-8`}>
        <div
          key={step}
          className="mx-auto flex max-w-[640px] flex-col gap-6"
          onKeyDown={onEnterInField(() => void handleSubmit())}
        >
          {(naming || goal) && nameField}

          {naming && text.trim() === '' && (
            <div role="group" aria-label="Exemples" className="-mt-2 flex flex-wrap gap-1.5">
              {EXAMPLES.map((example) => (
                <Chip key={example} label={example} active={false} onClick={() => pickExample(example)} />
              ))}
            </div>
          )}
          {naming && (
            <Field label="Méthode">
              <RadioList name="objectif-methode" options={METHODS} value={mode} onChange={pickMethod} />
            </Field>
          )}

          {!naming && (
            <>
              {goal && !isNumber && (
                <p className="text-base text-ink">
                  <span className="block text-sm text-muted">Méthode, fixée à la création</span>
                  <span className="font-semibold">{METHODS.find((m) => m.value === mode)!.label}</span>
                </p>
              )}

              {isNumber && (
                <>
                  <div role="group" aria-label="Unité">
                    <div className="mb-2 text-sm font-semibold text-ink">Unité</div>
                    <div className="flex flex-wrap gap-1.5">
                      {units.map((m) => (
                        <Chip key={m.unit} label={measureLabel(m.unit)} active={!manual.other && unit === m.unit} onClick={() => pickUnit(m)} />
                      ))}
                      <Chip
                        label="Autre"
                        active={manual.other === true}
                        onClick={() => {
                          if (!manual.other) set({ mode: 'QUANTITATIVE', unit: '', other: true });
                        }}
                      />
                    </div>
                  </div>
                  {manual.other && (
                    <div>
                      <Field label="Ce que tu comptes" htmlFor="objectif-unite" error={form.error('objectif-unite')}>
                        <input {...form.field('objectif-unite')} value={unit} onChange={(e) => set({ unit: e.target.value })} className={inputClass} />
                      </Field>
                      <div role="group" aria-label="Unités courantes" className="mt-2 flex flex-wrap gap-1.5">
                        {OTHER_GOAL_UNITS.filter((u) => !units.some((m) => m.unit === u)).map((u) => (
                          <Chip key={u} label={u} active={false} onClick={() => pickUnit({ unit: u })} />
                        ))}
                      </div>
                    </div>
                  )}
                  {saved && unit.trim() !== '' && unit.trim() !== saved.unit && (
                    <p role="status" className="-mt-3 text-sm text-ink">
                      Tes valeurs déjà notées en {unitName(saved.unit)} gardent leur nombre : elles ne sont pas converties.
                    </p>
                  )}
                  <Field label="Valeur de départ" htmlFor="objectif-depart" error={form.error('objectif-depart')}>
                    <div className="max-w-[260px]">
                      <NumberInput {...form.field('objectif-depart')} value={start} onChange={(next) => set({ start: next })} unit={unitName(unit.trim())} />
                    </div>
                  </Field>
                  <Field label="Cible" htmlFor="objectif-cible" error={form.error('objectif-cible')}>
                    <div className="max-w-[260px]">
                      <NumberInput {...form.field('objectif-cible')} value={target} onChange={(next) => set({ target: next })} unit={unitName(unit.trim())} />
                    </div>
                    {targetWillFollow && <p className="mt-2 text-sm text-muted">Elle se calculera depuis ta valeur de départ.</p>}
                  </Field>
                  {feeders.length > 0 && (
                    <Field label="Avancer avec une habitude" optional htmlFor="objectif-source">
                      <HabitPicker id="objectif-source" habits={feeders} value={feeder?.id ?? ''} onChange={setFeederId} none="Non, je note moi-même" />
                      {feeder && (
                        <p className="mt-2 text-sm text-muted">
                          Ce que tu notes sur « {feeder.name} » s’ajoutera ici, à partir du{' '}
                          {startDate ? format(parseISO(startDate), 'd MMMM', { locale: fr }) : 'début'}.
                        </p>
                      )}
                    </Field>
                  )}
                </>
              )}

              {mode === 'MILESTONES' && !goal && (
                <div className="flex flex-col gap-4">
                  <StepFields items={steps} onChange={setSteps} onAdd={() => setSteps((prev) => [...prev, newStep()])} idPrefix="objectif-etape" />
                  <p className="text-sm text-muted">Tu pourras en ajouter à tout moment depuis l’objectif.</p>
                </div>
              )}

              {mode === 'QUALITATIVE' && (
                <Field label="Habitude suivie" error={form.error('objectif-habitude')}>
                  {habits?.length === 0 ? (
                    <p id="objectif-habitude" tabIndex={-1} className="text-base text-ink">Tu n’as pas encore d’habitude à lier. Crée-la d’abord.</p>
                  ) : (
                    <HabitPicker id="objectif-habitude" habits={habits ?? []} value={habitId} onChange={setHabitId} />
                  )}
                </Field>
              )}

              <Field label="Début">
                <Segmented
                  options={[{ value: 'today', label: 'Aujourd’hui' }, { value: 'other', label: 'Autre date' }] as const}
                  value={startOpen ? 'other' : 'today'}
                  onChange={(next) => {
                    setStartOpen(next === 'other');
                    if (next === 'today') setStartDate(dayKey(now));
                  }}
                />
              </Field>
              {startOpen && (
                <Field label="Date de début" htmlFor="objectif-debut" error={form.error('objectif-debut')}>
                  <input {...form.field('objectif-debut')} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={`${inputClass} max-w-[220px]`} />
                </Field>
              )}

              {/* Dit tout de suite : les deux dates peuvent se croiser sans qu'on le voie. */}
              <Field
                label="Échéance"
                htmlFor="objectif-echeance"
                error={form.error('objectif-echeance') ?? (beforeStart ? (problems['objectif-echeance'] || undefined) : undefined)}
              >
                <input {...form.field('objectif-echeance')} type="date" value={targetDate} onChange={(e) => set({ targetDate: e.target.value })} className={`${inputClass} max-w-[220px]`} />
                {!goal && (
                  <div role="group" aria-label="Dans combien de temps" className="mt-2 flex flex-wrap gap-1.5">
                    {dates.map((d) => (
                      <Chip key={d.label} label={d.label} active={targetDate === d.value} onClick={() => set({ targetDate: d.value })} />
                    ))}
                  </div>
                )}
              </Field>

              <div>
                <button type="button" className={linkButton} aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
                  <Icon name={moreOpen ? 'chevronUp' : 'chevronDown'} size={20} />
                  Priorité, description, catégorie
                </button>
                {moreOpen && (
                  <div className="mt-4 flex flex-col gap-6">
                    <Field label="Priorité">
                      <Segmented options={PRIORITIES} value={priority} onChange={setPriority} />
                    </Field>
                    <Field label="Description" optional htmlFor="objectif-description">
                      <textarea id="objectif-description" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={`${inputClass} resize-none`} />
                    </Field>
                    <Field label="Catégorie" optional htmlFor="objectif-categorie">
                      <input id="objectif-categorie" value={category} maxLength={CATEGORY_MAX_LENGTH} onChange={(e) => setCategory(e.target.value)} className={inputClass} />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {CATEGORY_SUGGESTIONS.map((c) => (
                          <Chip key={c} label={c} dot={categoryColor(c)} active={category.trim() === c} onClick={() => setCategory(category.trim() === c ? '' : c)} />
                        ))}
                      </div>
                    </Field>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <FormActions label={naming ? 'Continuer' : 'Enregistrer'} onSubmit={() => void handleSubmit()} onCancel={onCancel} />
    </div>
  );
}
