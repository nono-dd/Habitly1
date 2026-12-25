import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { addMonths, addYears, format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { ChecklistItem, Goal, GoalPriority, GoalTracking } from '../../db/types.ts';
import type { GoalDraft } from '../../hooks/useGoals.ts';
import { useActiveHabits } from '../../hooks/useHabits.ts';
import { dayKey } from '../../lib/frequency.ts';
import { parseGoalPhrase, type GoalFound, type GoalPhrase } from '../../lib/goalPhrase.ts';
import { formatNumber } from '../../lib/tracking.ts';
import {
  sanitizeText,
  HABIT_NAME_MAX_LENGTH,
  CATEGORY_MAX_LENGTH,
  MAX_QUANTITY_VALUE,
} from '../../lib/validation.ts';
import { CATEGORY_SUGGESTIONS } from '../../constants/habitOptions.ts';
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
import { PhraseChips } from '../ui/PhraseChips.tsx';
import { StepFields } from '../ui/StepFields.tsx';

const PHRASE_MAX_LENGTH = 140;

type Mode = GoalTracking['type'];

const MODES: readonly { value: Mode; label: string }[] = [
  { value: 'MILESTONES', label: 'Des étapes' },
  { value: 'QUANTITATIVE', label: 'Un chiffre' },
  { value: 'QUALITATIVE', label: 'Une habitude' },
];

const PRIORITIES: { value: GoalPriority; label: string }[] = [
  { value: 'low', label: 'Basse' },
  { value: 'medium', label: 'Moyenne' },
  { value: 'high', label: 'Haute' },
];

const UNITS = ['kg', '€', 'km', 'livres', 'pages', '%'];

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

/**
 * Nombre tapé, ou `null`. Contrairement à `parseQuantity`, zéro et le négatif
 * sont légitimes (un solde, une dette) : on ne borne que la grandeur.
 */
function parseValue(raw: string): number | null {
  const text = raw.replace(/\s/g, '').replace(',', '.');
  const n = Number(text);
  return text !== '' && Number.isFinite(n) && Math.abs(n) <= MAX_QUANTITY_VALUE ? n : null;
}

const newStep = (): ChecklistItem => ({ id: crypto.randomUUID(), label: '' });

/** Réglages faits à la main : ils priment sur la phrase. */
interface Manual {
  targetDate?: string;
  mode?: Mode;
  start?: string;
  target?: string;
  unit?: string;
}

interface GoalFormProps {
  /** Objectif à éditer ; absent = création. */
  goal?: Goal;
  /** `steps` : intitulés des premières étapes, toujours vide en édition. */
  onSubmit: (draft: GoalDraft, steps: string[]) => void | Promise<void>;
  onAbandon?: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Création et édition d'un objectif, sur le modèle de `HabitForm` : une PHRASE
 * (cf. `lib/goalPhrase`) règle l'échéance et le chiffre à atteindre, corrigeables
 * dessous ; le reste est replié. En édition, ce champ redevient un simple titre.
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
  /** Le début est replié : on ouvre le bloc quand c'est lui qu'il faut corriger. */
  const [moreOpen, setMoreOpen] = useState(goal !== undefined);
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
  const startValue = parseValue(start);
  // « Perdre 5 kg » : la cible se calcule dès que le départ est connu.
  const fromDelta =
    amount?.delta !== undefined && startValue !== null
      ? Math.round((startValue + amount.delta) * 100) / 100
      : undefined;
  const target = manual.target ?? known(amount?.target ?? fromDelta ?? saved?.targetValue) ?? '';
  const targetValue = parseValue(target);
  const unit = manual.unit ?? amount?.unit ?? saved?.unit ?? '';

  const habit = habits?.find((h) => h.id === habitId);
  const filledSteps = steps
    .map((s) => sanitizeText(s.label, HABIT_NAME_MAX_LENGTH))
    .filter((label) => label.length > 0);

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
        else for (const k of ['mode', 'start', 'target', 'unit'] as const) delete kept[k];
      }
      return kept;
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
      setTried(true);
      // Ouvert tout de suite : un champ replié ne peut pas recevoir le focus.
      if (errors.startDate) flushSync(() => setMoreOpen(true));
      const id = errors.title
        ? 'objectif-titre'
        : errors.date
          ? 'objectif-echeance'
          : errors.start
            ? 'objectif-depart'
            : errors.target || errors.same
              ? 'objectif-cible'
              : errors.unit
                ? 'objectif-unite'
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

  const summary = [
    targetDate && `Pour le ${format(parseISO(targetDate), 'd MMMM yyyy', { locale: fr })}`,
    isNumber && startValue !== null && targetValue !== null && unit.trim()
      ? `de ${formatNumber(startValue)} à ${formatNumber(targetValue)} ${unit.trim()}`
      : null,
    !goal && mode === 'MILESTONES' && filledSteps.length > 0
      ? `${filledSteps.length} étape${filledSteps.length > 1 ? 's' : ''}`
      : null,
    mode === 'QUALITATIVE' && habit ? `avec « ${habit.name} »` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const invalid = (bad: boolean) => (tried && bad ? '!border-danger' : '');

  return (
    <div>
      <BackHeader title={goal ? 'Modifier l’objectif' : 'Nouvel objectif'} parent="Objectifs" onBack={onCancel} />

      {/* Même répartition que HabitForm : ce qu'on écrit, puis ce que ça règle. */}
      <div
        className={`${pageWidth} grid grid-cols-1 gap-5 pb-6 pt-2 md:pt-6 xl:grid-cols-2 xl:items-start xl:gap-8`}
      >
        <div className="flex min-w-0 flex-col gap-4">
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
            <div aria-live="polite">
              <PhraseChips
                words={phrase.found.filter(isUsed).map((f) => f.words)}
                onIgnore={(words) => setIgnored((prev) => [...prev, words])}
              />
              {/* Dit ici : au téléphone, le champ à remplir est plus bas que l'écran. */}
              {isNumber && amount && start.trim() === '' && (
                <p className="mt-2 text-sm text-ink">
                  Il manque ton point de départ
                  {amount.delta !== undefined ? ' : ce que tu vises se calculera tout seul.' : '.'}
                </p>
              )}
              {phrase.rhythm && mode !== 'QUALITATIVE' && (
                <p className="mt-2 text-sm text-ink">
                  « {phrase.rhythm} » est un rythme : il se suit avec une habitude.{' '}
                  {habits?.length === 0
                    ? 'Crée-la d’abord sur l’accueil, tu pourras ensuite la lier à un objectif.'
                    : 'Choisis « Une habitude » pour la lier à cet objectif.'}
                </p>
              )}
            </div>
          </Field>

          {!goal && text.trim() === '' && (
            <div role="group" aria-label="Exemples" className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((example) => (
                <Chip key={example} label={example} active={false} onClick={() => pickExample(example)} />
              ))}
            </div>
          )}

          {/* Rien à montrer sans titre. */}
          {title && (
            <div className="flex min-h-[84px] flex-col justify-center rounded-card bg-surface px-4 py-3 sm:px-5">
              <div className="line-clamp-2 break-words text-lg font-extrabold leading-tight tracking-tight text-ink">
                {title}
              </div>
              <div className="mt-1 text-sm text-muted" data-testid="objectif-resume">
                {summary}
              </div>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <section className="flex min-w-0 flex-col gap-5 rounded-card bg-surface p-4 sm:p-5">
            <Field label="Pour quand ?" htmlFor="objectif-echeance">
              <input
                id="objectif-echeance"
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
            </Field>

            <Field label="Comment mesurer l’avancée ?">
              {goal ? (
                <p className="text-base text-ink">
                  {MODES.find((m) => m.value === mode)!.label}{' '}
                  <span className="text-muted">(fixé à la création)</span>
                </p>
              ) : (
                <Segmented
                  className="max-sm:[&>button]:px-1"
                  options={MODES}
                  value={mode}
                  onChange={(m) => set({ mode: m })}
                />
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
                <div className="mt-3 flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="min-w-0">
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
                    <div className="min-w-0">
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
                    <div className="col-span-2 min-w-0 sm:col-span-1">
                      <label className="mb-1.5 block text-sm text-muted" htmlFor="objectif-unite">
                        De quoi ?
                      </label>
                      <input
                        id="objectif-unite"
                        value={unit}
                        onChange={(e) => set({ unit: e.target.value })}
                        placeholder="kg, €, livres…"
                        aria-invalid={tried && errors.unit}
                        className={`${inputClass} ${invalid(errors.unit)}`}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {UNITS.map((u) => (
                      <Chip key={u} label={u} active={unit.trim() === u} onClick={() => set({ unit: u })} />
                    ))}
                  </div>
                  {tried && (errors.start || errors.target || errors.same || errors.unit) && (
                    <FieldError>
                      {errors.start
                        ? `Indique d’où tu pars, avec un nombre de ${formatNumber(MAX_QUANTITY_VALUE)} au plus.`
                        : errors.target
                          ? `Indique le nombre que tu vises, ${formatNumber(MAX_QUANTITY_VALUE)} au plus.`
                          : errors.same
                            ? 'Tu vises déjà ton point de départ : change l’un des deux.'
                            : 'Indique ce que tu comptes : kg, €, livres…'}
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
            </Field>
          </section>

          {/* Rien d'indispensable ici : replié en création, ouvert en édition. */}
          <details
            open={moreOpen}
            onToggle={(e) => setMoreOpen(e.currentTarget.open)}
            className="group min-w-0 rounded-card bg-surface"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 text-base font-semibold text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
              Description, début, priorité et catégorie
              <Icon
                name="chevronDown"
                size={20}
                stroke={2}
                className="shrink-0 text-muted transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="flex flex-col gap-5 px-4 pb-4 pt-1 sm:px-5 sm:pb-5">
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

              <Field label="Priorité">
                <Segmented options={PRIORITIES} value={priority} onChange={setPriority} />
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
          </details>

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
