import { useMemo, useRef, useState } from 'react';
import type {
  ChecklistItem,
  Frequency,
  Habit,
  TrackingType,
  Weekday,
} from '../../db/types.ts';
import { useAllHabits, type HabitDraft } from '../../hooks/useHabits.ts';
import {
  sanitizeText,
  parseQuantity,
  HABIT_NAME_MAX_LENGTH,
  CATEGORY_MAX_LENGTH,
  MAX_QUANTITY_VALUE,
} from '../../lib/validation.ts';
import {
  WEEKDAYS_ORDERED,
  WEEKDAY_INITIALS,
  describeFrequency,
} from '../../lib/frequency.ts';
import { parseHabitPhrase, type Found, type HabitPhrase } from '../../lib/habitPhrase.ts';
import { formatNumber } from '../../lib/tracking.ts';
import { guessLook } from '../../constants/habitLooks.ts';
import {
  HABIT_ICONS,
  ICON_NAMES,
  HABIT_COLORS,
  HABIT_PALETTE,
  UNIT_SUGGESTIONS,
  CATEGORY_SUGGESTIONS,
} from '../../constants/habitOptions.ts';
import type { HabitTemplate } from '../../constants/habitTemplates.ts';
import { requestReminderPermission } from '../../hooks/useReminders.ts';
import { focusField } from '../ui/a11y.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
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
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { PhraseChips } from '../ui/PhraseChips.tsx';
import { StepFields } from '../ui/StepFields.tsx';
import { TemplateSuggestions } from './TemplateSuggestions.tsx';

/** Une phrase est plus longue que le nom qu'on en tire. */
const PHRASE_MAX_LENGTH = 140;

/** Étape vierge. Id tiré tout de suite (et non à l'enregistrement) : il sert
 *  déjà de clé de liste React pendant la saisie, et doit donc survivre au
 *  réordonnancement des champs comme aux frappes. */
function newItem(): ChecklistItem {
  return { id: crypto.randomUUID(), label: '' };
}

/** Façon de valider une journée, telle que saisie (l'objectif reste un texte). */
interface GoalDraft {
  mode: 'check' | 'quantity' | 'duration' | 'steps';
  target: string;
  unit: string;
}

const GOAL_MODES: readonly { value: GoalDraft['mode']; label: string }[] = [
  { value: 'check', label: 'Je coche' },
  { value: 'quantity', label: 'Une quantité' },
  { value: 'duration', label: 'Une durée' },
  { value: 'steps', label: 'Des étapes' },
];

const typed = (n: number) => String(n).replace('.', ',');

function goalFromTracking(tracking: TrackingType | undefined): GoalDraft {
  if (tracking?.type === 'CHECKLIST') return { mode: 'steps', target: '', unit: '' };
  if (tracking?.type !== 'QUANTITY') return { mode: 'check', target: '', unit: '' };
  return {
    mode: tracking.inputMode === 'timer' ? 'duration' : 'quantity',
    target: typed(tracking.target),
    unit: tracking.unit,
  };
}

/* Les ids existants sont CONSERVÉS : ce sont eux que les check-ins passés
   mémorisent (cf. `HabitLog.checkedItems`), en regénérer effacerait
   l'historique de ce qui a été coché. */
function stepsFromTracking(tracking: TrackingType | undefined): ChecklistItem[] {
  return tracking?.type === 'CHECKLIST' && tracking.items.length > 0
    ? tracking.items.map((i) => ({ ...i }))
    : [newItem(), newItem()];
}

/** Des jours précis, ou un nombre de fois par semaine. */
type Rhythm = { days: Weekday[]; times?: undefined } | { times: number; days?: undefined };

function rhythmOf(frequency: Frequency | undefined): Rhythm {
  if (frequency?.type === 'TIMES_PER_WEEK') return { times: frequency.times };
  return { days: frequency?.type === 'SPECIFIC_DAYS' ? frequency.days : WEEKDAYS_ORDERED };
}

/** Sept fois par semaine, c'est « chaque jour ». */
const TIMES_CHOICES = [1, 2, 3, 4, 5, 6];

/** Mots d'un nom de modèle à laisser tels quels : « Ranger 10 minutes » est un nom. */
const wordsFoundIn = (name: string) => parseHabitPhrase(name).found.map((f) => f.words);

/** Réglages faits à la main : ils priment sur la phrase et sur le modèle. */
interface Manual {
  days?: Rhythm;
  goal?: GoalDraft;
  reminder?: string;
  icon?: IconName;
  color?: string;
  category?: string;
}

interface HabitFormProps {
  /** Habitude à éditer ; absent = création. */
  habit?: Habit;
  /** Modèle de départ, choisi sur l'accueil. Ignoré en édition. */
  template?: HabitTemplate;
  /** Ce qu'un rappel implique ici, montré dès qu'une heure est choisie. */
  reminderNotice?: string;
  onSubmit: (draft: HabitDraft) => void | Promise<void>;
  onArchive?: () => void | Promise<void>;
  /** Suppression définitive (édition uniquement, cf. `deleteHabit`). */
  onDelete?: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Création et édition d'une habitude, sur un seul écran.
 *
 * En création, le premier champ est une PHRASE (cf. `lib/habitPhrase`) : ce
 * qu'elle dit règle les jours, l'objectif et le rappel, visibles dessous et
 * corrigeables d'un geste. Chaque réglage suit le même ordre de priorité :
 * fait à la main, sinon dit dans la phrase, sinon venu du modèle, sinon défaut.
 *
 * En édition, ce champ redevient un simple nom : renommer « Lire 20 pages » ne
 * doit pas changer l'objectif sans prévenir.
 */
export function HabitForm({ habit, template, reminderNotice, onSubmit, onArchive, onDelete, onCancel }: HabitFormProps) {
  const [model, setModel] = useState(habit ? undefined : template);
  const base = habit ?? model;

  const [text, setText] = useState(base?.name ?? '');
  /** Mots que l'utilisateur ne veut pas voir interprétés. */
  const [ignored, setIgnored] = useState<string[]>(() => wordsFoundIn(model?.name ?? ''));
  const [manual, setManual] = useState<Manual>({});
  const [items, setItems] = useState(() => stepsFromTracking(base?.tracking));
  /** Les messages d'erreur attendent une tentative d'envoi : reprocher un champ
   *  vide avant toute frappe est hostile. */
  const [tried, setTried] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  /** Envoi en cours : Entrée tapée deux fois créerait deux habitudes. */
  const sending = useRef(false);

  const allHabits = useAllHabits();

  const phrase: HabitPhrase = useMemo(
    () => (habit ? { name: text, found: [] } : parseHabitPhrase(text, ignored)),
    [habit, text, ignored],
  );
  const name = sanitizeText(phrase.name, HABIT_NAME_MAX_LENGTH);

  const rhythm: Rhythm =
    manual.days ??
    (phrase.times !== undefined
      ? { times: phrase.times }
      : phrase.days
        ? { days: phrase.days }
        : rhythmOf(base?.frequency));
  const days = rhythm.days ?? [];
  const goal: GoalDraft =
    manual.goal ??
    (phrase.goal ? { ...phrase.goal, target: typed(phrase.goal.target) } : goalFromTracking(base?.tracking));
  const reminderTime = manual.reminder ?? phrase.reminderTime ?? habit?.reminderTime ?? '';

  const guessed = useMemo(
    () => guessLook(text, (allHabits ?? []).map((h) => h.color)),
    [text, allHabits],
  );
  const icon = manual.icon ?? (base?.icon as IconName | undefined) ?? guessed.icon;
  const color = manual.color ?? base?.color ?? guessed.color;
  const category = manual.category ?? base?.category ?? '';

  /** Une habitude créée avec une ancienne palette garde sa teinte, proposée en
   *  tête : ouvrir ce formulaire ne doit pas la faire disparaître. */
  const original = habit?.color;
  const swatches: readonly { hex: string; name: string }[] =
    original && !HABIT_COLORS.includes(original)
      ? [{ hex: original, name: 'actuelle' }, ...HABIT_PALETTE]
      : HABIT_PALETTE;

  // Catégories proposées : la liste prédéfinie, complétée par celles déjà
  // utilisées sur d'autres habitudes (les personnalisées restent à un tap).
  const categoryChips = useMemo(() => {
    const used = new Set<string>();
    for (const h of allHabits ?? []) if (h.category) used.add(h.category);
    const extras = [...used]
      .filter((c) => !CATEGORY_SUGGESTIONS.includes(c))
      .sort((a, b) => a.localeCompare(b, 'fr'));
    return [...CATEGORY_SUGGESTIONS, ...extras];
  }, [allHabits]);

  /* ── Validation ── */
  const isDuration = goal.mode === 'duration';
  // « 10 000 » se tape avec son espace ; borné par lib/validation.
  const target = parseQuantity(goal.target.replace(/\s/g, ''));
  const unit = goal.unit.trim();
  /** Étapes retenues à l'enregistrement : une ligne laissée en blanc ne doit pas
   *  devenir une étape impossible à cocher. */
  const filledItems = items
    .map((i) => ({ ...i, label: sanitizeText(i.label, HABIT_NAME_MAX_LENGTH) }))
    .filter((i) => i.label.length > 0);

  const hasGoal = goal.mode === 'quantity' || isDuration;
  const errors = {
    name: name.length === 0,
    days: rhythm.days?.length === 0,
    unit: goal.mode === 'quantity' && unit.length === 0,
    target: hasGoal && target === null,
    steps: goal.mode === 'steps' && filledItems.length === 0,
  };
  const canSubmit = !Object.values(errors).some(Boolean);

  const everyDay = days.length === 7;
  const frequency: Frequency =
    rhythm.times !== undefined
      ? { type: 'TIMES_PER_WEEK', times: rhythm.times }
      : everyDay
        ? { type: 'DAILY' }
        : { type: 'SPECIFIC_DAYS', days };

  const summary = [
    describeFrequency(frequency),
    hasGoal && target !== null && unit ? `${formatNumber(target)} ${unit}` : null,
    goal.mode === 'steps' && filledItems.length > 0
      ? `${filledItems.length} étape${filledItems.length > 1 ? 's' : ''}`
      : null,
    reminderTime ? `rappel à ${reminderTime}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const set = (change: Partial<Manual>) => setManual((prev) => ({ ...prev, ...change }));
  const setGoal = (change: Partial<GoalDraft>) => set({ goal: { ...goal, ...change } });

  function handleText(next: string) {
    setText(next);
    if (habit) return;
    if (next.trim() === '') {
      // Tout effacer, c'est repartir de zéro : le modèle s'en va avec son nom.
      if (model) setItems(stepsFromTracking(undefined));
      setModel(undefined);
      setIgnored([]);
      return;
    }
    // Un réglage qu'on vient d'ÉCRIRE l'emporte sur un réglage fait plus tôt à la main.
    const before = new Set(phrase.found.map((f) => f.words));
    const fresh = parseHabitPhrase(next, ignored).found.filter((f) => !before.has(f.words));
    if (fresh.length > 0) {
      setManual((prev) => {
        const kept = { ...prev };
        for (const f of fresh) delete kept[f.kind];
        return kept;
      });
    }
  }

  function pickTemplate(picked: HabitTemplate) {
    setModel(picked);
    setText(picked.name);
    setIgnored(wordsFoundIn(picked.name));
    setManual({});
    setItems(stepsFromTracking(picked.tracking));
    setTried(false);
    // La suggestion touchée disparaît : sans cela, le focus se perdrait avec elle.
    nameRef.current?.focus();
  }

  function setGoalMode(mode: GoalDraft['mode']) {
    if (mode === goal.mode) return;
    set({
      goal: {
        mode,
        target: mode === 'duration' ? '10' : '',
        unit: mode === 'duration' ? 'min' : '',
      },
    });
  }

  async function handleSubmit() {
    if (sending.current) return;
    // Bouton laissé actif : grisé, il ne dirait pas ce qui manque. Le clic
    // affiche les messages et mène au PREMIER champ à compléter.
    if (!canSubmit) {
      setTried(true);
      const id = errors.name
        ? 'habit-nom'
        : errors.days
          ? 'habit-jour-1'
          : errors.target
            ? 'habit-target'
            : errors.unit
              ? 'habit-unit'
              : 'habit-etape-1';
      focusField(id);
      return;
    }
    // Demandé ici, dans la foulée du geste, et seulement pour un rappel nouveau.
    if (reminderTime && reminderTime !== habit?.reminderTime) void requestReminderPermission();

    const tracking: TrackingType =
      goal.mode === 'steps'
        ? { type: 'CHECKLIST', items: filledItems }
        : hasGoal
          ? { type: 'QUANTITY', unit, target: target!, inputMode: isDuration ? 'timer' : 'manual' }
          : { type: 'BOOLEAN' };
    sending.current = true;
    try {
      await onSubmit({
        name,
        icon,
        color,
        frequency,
        tracking,
        // `undefined` explicite pour effacer la valeur en édition (Dexie retire la clé).
        category: sanitizeText(category, CATEGORY_MAX_LENGTH) || undefined,
        reminderTime: reminderTime || undefined,
      });
    } finally {
      sending.current = false;
    }
  }

  /** Ce que la phrase règle vraiment : un réglage repris à la main n'en vient plus. */
  const understood = phrase.found.filter((f) => manual[f.kind] === undefined);

  return (
    <div>
      <BackHeader title={habit ? 'Modifier l’habitude' : 'Nouvelle habitude'} parent="Aujourd’hui" onBack={onCancel} />

      {/* Une colonne jusqu'à la tablette ; sur ordinateur, ce qu'on écrit à gauche
          et ce que ça règle à droite, visibles ensemble. */}
      <div
        className={`${pageWidth} grid grid-cols-1 gap-5 pb-6 pt-2 md:pt-6 xl:grid-cols-2 xl:items-start xl:gap-8`}
      >
        <div className="flex min-w-0 flex-col gap-4">
          <Field label={habit ? 'Nom' : 'Que veux-tu faire ?'} htmlFor="habit-nom">
            <input
              ref={nameRef}
              id="habit-nom"
              value={text}
              maxLength={habit ? HABIT_NAME_MAX_LENGTH : PHRASE_MAX_LENGTH}
              onChange={(e) => handleText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) void handleSubmit();
              }}
              placeholder="ex. Lire 20 pages à 21h"
              autoComplete="off"
              // Champ déjà rempli : le clavier du téléphone cacherait les réglages.
              autoFocus={!base}
              aria-invalid={tried && errors.name}
              aria-describedby={tried && errors.name ? 'habit-nom-erreur' : undefined}
              className={`${inputClass} md:py-3 md:text-lg ${tried && errors.name ? '!border-danger' : ''}`}
            />
            {tried && errors.name && (
              <FieldError id="habit-nom-erreur">Donne un nom à ton habitude.</FieldError>
            )}
            {!habit && (
              <PhraseReading
                found={understood}
                unsupported={phrase.unsupported}
                reminderNotice={reminderNotice}
                onIgnore={(words) => setIgnored((prev) => [...prev, words])}
              />
            )}
          </Field>

          {!habit && (
            <TemplateSuggestions
              query={model && text === model.name ? null : text}
              habits={allHabits}
              onPick={pickTemplate}
            />
          )}

          {/* Aperçu : la ligne telle qu'elle sera une fois faite. Rien à montrer sans nom. */}
          {name && (
            <div
              className="flex min-h-[84px] items-center gap-3.5 rounded-card px-4 py-3 text-on-color transition-colors"
              style={{ background: color }}
            >
              <span
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-chip bg-on-color"
                style={{ color }}
              >
                <Icon name={icon} size={25} stroke={1.9} />
              </span>
              <div className="min-w-0">
                <div className="line-clamp-2 break-words text-lg font-extrabold leading-tight tracking-tight">
                  {name}
                </div>
                <div className="mt-0.5 text-sm" data-testid="habit-resume">
                  {summary}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <section className="flex min-w-0 flex-col gap-5 rounded-card bg-surface p-4 sm:p-5">
            <Field label="À quel rythme ?">
              <Segmented
                className="!grid grid-cols-2 sm:!flex sm:[&>button]:px-2"
                options={[
                  { value: 'all', label: 'Chaque jour' },
                  { value: 'week', label: 'En semaine' },
                  { value: 'custom', label: 'Au choix' },
                  { value: 'times', label: 'Fois par semaine' },
                ]}
                value={
                  rhythm.times !== undefined ? 'times' : everyDay ? 'all' : isWorkWeek(days) ? 'week' : 'custom'
                }
                onChange={(v) => {
                  if (v === 'times') set({ days: { times: rhythm.times ?? 3 } });
                  else set({ days: { days: v === 'all' ? WEEKDAYS_ORDERED : v === 'week' ? [1, 2, 3, 4, 5] : [] } });
                }}
              />
              {rhythm.times !== undefined ? (
                <>
                  <div className="mt-2 grid grid-cols-6 gap-1.5">
                    {TIMES_CHOICES.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => set({ days: { times: n } })}
                        aria-label={`${n} fois par semaine`}
                        aria-pressed={n === rhythm.times}
                        className={`flex h-11 items-center justify-center rounded-chip text-base font-bold transition-colors ${
                          n === rhythm.times ? 'bg-ink text-frame' : 'bg-surface-2 text-muted hover:text-ink'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-sm text-muted">Les jours que tu veux, du lundi au dimanche.</p>
                </>
              ) : (
                <div className="mt-2 grid grid-cols-7 gap-1.5">
                  {WEEKDAYS_ORDERED.map((day) => {
                    const selected = days.includes(day);
                    return (
                      <button
                        key={day}
                        id={`habit-jour-${day}`}
                        type="button"
                        onClick={() =>
                          set({ days: { days: selected ? days.filter((d) => d !== day) : [...days, day] } })
                        }
                        aria-label={DAY_LABELS[day]}
                        aria-pressed={selected}
                        className={`flex h-11 items-center justify-center rounded-chip text-base font-bold transition-colors ${
                          selected ? 'bg-ink text-frame' : 'bg-surface-2 text-muted hover:text-ink'
                        }`}
                      >
                        {WEEKDAY_INITIALS[day]}
                      </button>
                    );
                  })}
                </div>
              )}
              {tried && errors.days && <FieldError>Choisis au moins un jour.</FieldError>}
            </Field>

            <Field label="Comment tu la valides ?">
              <Segmented
                className="!grid grid-cols-2 sm:!flex"
                options={GOAL_MODES}
                value={goal.mode}
                onChange={setGoalMode}
              />

              {hasGoal && (
                <div className="mt-3 flex flex-col gap-3">
                  <div className="flex items-end gap-3">
                    <div className="w-28 shrink-0">
                      <label className="mb-1.5 block text-sm text-muted" htmlFor="habit-target">
                        Par jour
                      </label>
                      <input
                        id="habit-target"
                        inputMode="decimal"
                        value={goal.target}
                        onChange={(e) => setGoal({ target: e.target.value })}
                        placeholder={isDuration ? '10' : '20'}
                        aria-invalid={tried && errors.target}
                        className={`${inputClass} ${tried && errors.target ? '!border-danger' : ''}`}
                      />
                    </div>
                    {isDuration ? (
                      <Segmented
                        className="flex-1"
                        options={[
                          { value: 'min', label: 'minutes' },
                          { value: 's', label: 'secondes' },
                        ]}
                        value={goal.unit}
                        onChange={(u) => setGoal({ unit: u })}
                      />
                    ) : (
                      <div className="min-w-0 flex-1">
                        <label className="mb-1.5 block text-sm text-muted" htmlFor="habit-unit">
                          De quoi ?
                        </label>
                        <input
                          id="habit-unit"
                          value={goal.unit}
                          onChange={(e) => setGoal({ unit: e.target.value })}
                          placeholder="pages, km, L…"
                          aria-invalid={tried && errors.unit}
                          className={`${inputClass} ${tried && errors.unit ? '!border-danger' : ''}`}
                        />
                      </div>
                    )}
                  </div>
                  {isDuration ? (
                    <p className="text-sm text-muted">Un chronomètre t’attendra sur l’accueil.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {UNIT_SUGGESTIONS.map((u) => (
                        <Chip key={u} label={u} active={unit === u} onClick={() => setGoal({ unit: u })} />
                      ))}
                    </div>
                  )}
                  {tried && (errors.target || errors.unit) && (
                    <FieldError>
                      {errors.target
                        ? `Indique un nombre entre 0 et ${formatNumber(MAX_QUANTITY_VALUE)}.`
                        : 'Indique ce que tu comptes : pages, km, verres…'}
                    </FieldError>
                  )}
                </div>
              )}

              {goal.mode === 'steps' && (
                <div className="mt-3 flex flex-col gap-2">
                  <p className="text-sm text-muted">
                    La journée est validée quand toutes les étapes sont cochées.
                  </p>
                  <StepFields
                    items={items}
                    onChange={setItems}
                    onAdd={() => setItems((prev) => [...prev, newItem()])}
                    idPrefix="habit-etape"
                  />
                  {tried && errors.steps && <FieldError>Donne un intitulé à au moins une étape.</FieldError>}
                </div>
              )}
            </Field>
          </section>

          {/* Rien d'indispensable ici : replié en création, ouvert quand on vient
              justement modifier. */}
          <details open={habit !== undefined} className="group min-w-0 rounded-card bg-surface">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 text-base font-semibold text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
              Rappel, icône, couleur et catégorie
              <Icon
                name="chevronDown"
                size={20}
                stroke={2}
                className="shrink-0 text-muted transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="flex flex-col gap-5 px-4 pb-4 pt-1 sm:px-5 sm:pb-5">
              <Field label="Rappel" htmlFor="habit-rappel">
                <div className="flex items-center gap-3">
                  <input
                    id="habit-rappel"
                    type="time"
                    value={reminderTime}
                    onChange={(e) => set({ reminder: e.target.value })}
                    className={inputClass}
                  />
                  {reminderTime ? (
                    <button
                      type="button"
                      onClick={() => set({ reminder: '' })}
                      className="min-h-11 px-2 text-sm font-semibold text-muted hover:text-ink"
                    >
                      Désactiver
                    </button>
                  ) : (
                    <span className="shrink-0 text-sm text-muted">Aucun rappel</span>
                  )}
                </div>
                <p className="mt-2 text-sm text-muted">
                  La notification ne part que si l’app est ouverte à cette heure-là.{' '}
                  {reminderTime && reminderNotice}
                </p>
              </Field>

              <Field label="Icône">
                <div className="grid grid-cols-6 gap-2 sm:grid-cols-9">
                  {HABIT_ICONS.map((option) => {
                    const selected = option === icon;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => set({ icon: option })}
                        aria-label={`Icône ${ICON_NAMES[option] ?? option}`}
                        aria-pressed={selected}
                        className={`flex aspect-square items-center justify-center rounded-chip transition-colors ${
                          selected ? 'text-on-color' : 'bg-surface-2 text-muted hover:text-ink'
                        }`}
                        style={selected ? { background: color } : undefined}
                      >
                        <Icon name={option} size={22} stroke={1.9} />
                      </button>
                    );
                  })}
                </div>
              </Field>

              <Field label="Couleur">
                <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                  {swatches.map((c) => {
                    const selected = c.hex === color;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => set({ color: c.hex })}
                        aria-label={`Couleur ${c.name}`}
                        aria-pressed={selected}
                        className="flex aspect-square items-center justify-center rounded-chip text-on-color"
                        style={{ background: c.hex }}
                      >
                        {selected && <Icon name="check" size={22} stroke={3} />}
                      </button>
                    );
                  })}
                </div>
              </Field>

              <Field label="Catégorie" htmlFor="habit-categorie">
                <input
                  id="habit-categorie"
                  value={category}
                  maxLength={CATEGORY_MAX_LENGTH}
                  onChange={(e) => set({ category: e.target.value })}
                  placeholder="ex. Santé, Sport, Esprit"
                  className={inputClass}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {categoryChips.map((c) => (
                    <Chip
                      key={c}
                      label={c}
                      active={category.trim() === c}
                      onClick={() => set({ category: category.trim() === c ? '' : c })}
                    />
                  ))}
                </div>
              </Field>
            </div>
          </details>

          {/* Archivage / suppression (édition uniquement) */}
          {habit && onArchive && (
            <button onClick={() => setConfirmArchive(true)} className={secondaryButton}>
              <Icon name="archive" size={16} />
              Archiver l’habitude
            </button>
          )}
          {habit && onDelete && (
            <button
              onClick={() => setConfirmDelete(true)}
              className={`${secondaryButton} !text-danger`}
            >
              <Icon name="trash" size={16} />
              Supprimer définitivement
            </button>
          )}
        </div>
      </div>

      <FormActions
        label={habit ? 'Enregistrer' : 'Créer l’habitude'}
        onSubmit={() => void handleSubmit()}
        onCancel={onCancel}
        disabled={!canSubmit}
      />

      {confirmDelete && habit && onDelete && (
        <ConfirmDialog
          title={`Supprimer « ${habit.name} » ?`}
          message="L’habitude disparaît définitivement de l’application. Ses check-ins et ses badges sont conservés : ils resteront dans tes statistiques passées et tes sauvegardes, mais ne seront plus rattachés à une habitude."
          confirmLabel="Supprimer"
          destructive
          onConfirm={() => {
            setConfirmDelete(false);
            void onDelete();
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {confirmArchive && habit && onArchive && (
        <ConfirmDialog
          title={`Archiver « ${habit.name} » ?`}
          message="L’habitude quitte l’accueil et ne compte plus dans les statistiques du jour. Son historique, ses séries et ses badges sont conservés — tu pourras la restaurer depuis l’accueil."
          confirmLabel="Archiver"
          onConfirm={() => {
            setConfirmArchive(false);
            void onArchive();
          }}
          onCancel={() => setConfirmArchive(false)}
        />
      )}
    </div>
  );
}

const DAY_LABELS: Record<Weekday, string> = {
  1: 'Lundi',
  2: 'Mardi',
  3: 'Mercredi',
  4: 'Jeudi',
  5: 'Vendredi',
  6: 'Samedi',
  0: 'Dimanche',
};

const isWorkWeek = (days: readonly Weekday[]) =>
  days.length === 5 && !days.includes(6) && !days.includes(0);

/** Ce que l'app a compris de la phrase, et ce qu'elle ne sait pas suivre. */
function PhraseReading({
  found,
  unsupported,
  reminderNotice,
  onIgnore,
}: {
  found: readonly Found[];
  unsupported: string | undefined;
  reminderNotice: string | undefined;
  onIgnore: (words: string) => void;
}) {
  return (
    <div aria-live="polite">
      <PhraseChips words={found.map((f) => f.words)} onIgnore={onIgnore} />
      {found.some((f) => f.kind === 'reminder') && (
        <p className="mt-2 text-sm text-muted">
          Le rappel ne s’affiche que si l’app est ouverte. {reminderNotice}
        </p>
      )}
      {unsupported && (
        <p className="mt-2 text-sm text-ink">
          L’app ne sait pas encore suivre « {unsupported} ». Choisis plutôt des jours
          précis ou un nombre de fois par semaine.
        </p>
      )}
    </div>
  );
}
