import { useMemo, useRef, useState } from 'react';
import type {
  ChecklistItem,
  Frequency,
  Habit,
  TrackingType,
  Weekday,
} from '../../db/types.ts';
import { useAllHabits, type HabitDraft } from '../../hooks/useHabits.ts';
import { useToday } from '../../hooks/useToday.ts';
import { useFormCheck, type Problems } from '../../hooks/useFormCheck.ts';
import { leave, useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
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
  dayKey,
  describeEnd,
  describeFrequency,
  nextDueDate,
  quotaOf,
} from '../../lib/frequency.ts';
import { parseHabitPhrase, type FoundKind, type HabitPhrase } from '../../lib/habitPhrase.ts';
import { formatNumber, unitFor } from '../../lib/tracking.ts';
import { guessLook } from '../../constants/habitLooks.ts';
import {
  HABIT_ICONS,
  ICON_NAMES,
  HABIT_COLORS,
  HABIT_PALETTE,
  CATEGORY_SUGGESTIONS,
} from '../../constants/habitOptions.ts';
import {
  OTHER_HABIT_MEASURES,
  habitMeasures,
  measureLabel,
  obviousMeasure,
  stepTarget,
  unitName,
  withMeasures,
  type Measure,
} from '../../constants/measures.ts';
import type { HabitTemplate } from '../../constants/habitTemplates.ts';
import { requestReminderPermission } from '../../hooks/useReminders.ts';
import { MOMENT_LABELS, type Moment } from '../../lib/moments.ts';
import { onEnterInField } from '../ui/a11y.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import {
  BackHeader,
  Chip,
  Field,
  FieldError,
  FormActions,
  inputClass,
  pageWidth,
  secondaryButton,
} from '../ui/kit.tsx';
import { DeleteHabitDialog } from './DeleteHabitDialog.tsx';
import { NumberInput } from '../ui/NumberInput.tsx';
import { Setting } from '../ui/Setting.tsx';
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
  /** « Autre » : l'unité s'écrit à la main. */
  other?: boolean;
}

const typed = (n: number) => String(n).replace('.', ',');

const goalFromMeasure = ({ mode, unit, target }: Measure): GoalDraft => ({ mode, unit, target: typed(target) });

/** La mesure qu'un objectif représente, pour la reproposer telle quelle. */
function measuresOf(goal: GoalDraft): Measure[] {
  if ((goal.mode !== 'quantity' && goal.mode !== 'duration') || goal.other) return [];
  const target = parseQuantity(goal.target);
  return target === null ? [] : [{ mode: goal.mode, unit: goal.unit, target }];
}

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

/** Ce qui serait perdu en quittant le formulaire, sous une forme comparable. */
const settingsKey = (
  rhythm: Rhythm, end: string, goal: GoalDraft, items: ChecklistItem[], reminder: string,
  icon: string | undefined, color: string | undefined, category: string,
) =>
  JSON.stringify([
    rhythm.kind === 'days' ? [...rhythm.days].sort() : Object.values(rhythm), end,
    goal.mode,
    goal.mode === 'steps' ? items.map((i) => i.label.trim()).filter(Boolean) : [goal.target, goal.unit],
    reminder, icon, color, category.trim(),
  ]);

/** Des jours précis, un nombre de fois sur une période, ou un intervalle (tel que tapé)
 *  et la prochaine date. */
type Rhythm =
  | { kind: 'days'; days: Weekday[] }
  | { kind: 'week' | 'month'; times: number }
  | { kind: 'every'; every: string; next: string };

const EVERY_DAY: Rhythm = { kind: 'days', days: WEEKDAYS_ORDERED };

function rhythmOf(frequency: Frequency | undefined, today: Date): Rhythm {
  const quota = frequency && quotaOf(frequency);
  if (quota) return { kind: quota.period, times: quota.times };
  if (frequency?.type === 'EVERY_N_DAYS') {
    return { kind: 'every', every: String(frequency.every), next: dayKey(nextDueDate(frequency, today)!) };
  }
  return frequency?.type === 'SPECIFIC_DAYS' ? { kind: 'days', days: frequency.days } : EVERY_DAY;
}

/** Le rythme dit par la phrase, s'il y en a un. */
function rhythmFromPhrase({ days, times, monthly, every }: HabitPhrase, today: Date): Rhythm | undefined {
  if (every) {
    // « Toutes les 2 semaines le lundi » commence lundi prochain.
    const first = days ? nextDueDate({ type: 'SPECIFIC_DAYS', days }, today)! : today;
    return { kind: 'every', every: String(every), next: dayKey(first) };
  }
  if (times) return { kind: 'week', times };
  if (monthly) return { kind: 'month', times: monthly };
  return days && { kind: 'days', days };
}

/** Sept fois par semaine, c'est « chaque jour ». */
const TIMES_CHOICES = [1, 2, 3, 4, 5, 6];
const RHYTHM_FIELDS = ['habit-jour-1', 'habit-intervalle', 'habit-prochaine', 'habit-fin'];
const MIN_INTERVAL = 2;
const MAX_INTERVAL = 90;

/** Mots d'un nom de modèle à laisser tels quels : « Ranger 10 minutes » est un nom. */
const wordsFoundIn = (name: string) => parseHabitPhrase(name).found.map((f) => f.words);

/** Réglages faits à la main : ils priment sur la phrase et sur le modèle. */
interface Manual {
  days?: Rhythm;
  end?: string;
  goal?: GoalDraft;
  reminder?: string;
  moment?: Moment;
  icon?: IconName;
  color?: string;
  category?: string;
}

/** Les lignes de réglage ; une seule s'ouvre à la fois. */
type Section = FoundKind | 'look' | 'moment';

interface HabitFormProps {
  parent?: string;
  /** Habitude à éditer ; absent = création. */
  habit?: Habit;
  /** Modèle de départ, choisi sur l'accueil. Ignoré en édition. */
  template?: HabitTemplate;
  /** Ce qu'un rappel implique ici, montré dès qu'une heure est choisie. */
  reminderNotice?: string;
  /** Ce qu'une date de fin implique ici pour le rappel. */
  endNotice?: string;
  onSubmit: (draft: HabitDraft) => void | Promise<void>;
  onArchive?: () => void | Promise<void>;
  /** Suppression définitive (édition uniquement, cf. `deleteHabit`). */
  privateSpace?: boolean;
  onDelete?: () => void | Promise<void>;
  onCancel: () => void;
}

/**
 * Création et édition d'une habitude, sur un seul écran.
 *
 * Un nom suffit : tout le reste a déjà une valeur, montrée sur une ligne qu'on
 * n'ouvre que pour la changer. Rien d'autre que le champ avant la première lettre.
 *
 * En création, ce champ est une PHRASE (cf. `lib/habitPhrase`) : ce qu'elle dit
 * remplit les lignes. Chaque réglage suit le même ordre de priorité : fait à la
 * main, sinon dit dans la phrase, sinon venu du modèle, sinon évident d'après le nom
 * (l'eau en litres, cf. `constants/measures`), sinon défaut.
 *
 * En édition, ce champ redevient un simple nom : renommer « Lire 20 pages » ne
 * doit pas changer l'objectif sans prévenir.
 */
export function HabitForm({ habit, template, reminderNotice, endNotice, onSubmit, onArchive, onDelete, onCancel, privateSpace, parent }: HabitFormProps) {
  const [model, setModel] = useState(habit ? undefined : template);
  const base = habit ?? model;

  const [text, setText] = useState(base?.name ?? '');
  /** Mots que l'utilisateur ne veut pas voir interprétés. */
  const [ignored, setIgnored] = useState<string[]>(() => wordsFoundIn(model?.name ?? ''));
  const [manual, setManual] = useState<Manual>({});
  const [items, setItems] = useState(() => stepsFromTracking(base?.tracking));
  const [open, setOpen] = useState<Section | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const allHabits = useAllHabits();
  const today = useToday();
  const todayKey = dayKey(today);

  const phrase: HabitPhrase = useMemo(
    () => (habit ? { name: text, found: [] } : parseHabitPhrase(text, ignored)),
    [habit, text, ignored],
  );
  const name = sanitizeText(phrase.name, HABIT_NAME_MAX_LENGTH);

  const rhythm: Rhythm = manual.days ?? rhythmFromPhrase(phrase, today) ?? rhythmOf(base?.frequency, today);
  const days = rhythm.kind === 'days' ? rhythm.days : [];
  const endDate = manual.end ?? habit?.endDate ?? '';
  // Un mot rendu au nom (« Garder « 2 L » ») dit qu'on ne veut pas être deviné.
  const obvious = base || ignored.length > 0 || phrase.unsupported ? undefined : obviousMeasure(name);
  /** L'objectif avant toute retouche. */
  const initialGoal: GoalDraft = phrase.goal
    ? goalFromMeasure(phrase.goal)
    : obvious
      ? goalFromMeasure(obvious)
      : goalFromTracking(base?.tracking);
  const goal = manual.goal ?? initialGoal;
  const reminderTime = manual.reminder ?? phrase.reminderTime ?? habit?.reminderTime ?? '';
  const moment = manual.moment ?? habit?.moment ?? 'any';

  const guessed = useMemo(
    () => guessLook(text, (allHabits ?? []).map((h) => h.color)),
    [text, allHabits],
  );
  const icon = manual.icon ?? (base?.icon as IconName | undefined) ?? guessed.icon;
  const color = manual.color ?? base?.color ?? guessed.color;
  const category = manual.category ?? base?.category ?? '';

  // Comparé à l'habitude ou au modèle de départ : le toucher puis repartir ne perd rien,
  // pas plus que remettre un réglage à sa valeur d'origine.
  useUnsavedGuard(
    text.trim() !== (base?.name ?? '') ||
      moment !== (habit?.moment ?? 'any') ||
      settingsKey(rhythm, endDate, goal, items, reminderTime, manual.icon ?? base?.icon, manual.color ?? base?.color, category) !==
        settingsKey(
          rhythmOf(base?.frequency, today),
          habit?.endDate ?? '',
          goalFromTracking(base?.tracking),
          stepsFromTracking(base?.tracking),
          habit?.reminderTime ?? '',
          base?.icon,
          base?.color,
          base?.category ?? '',
        ),
  );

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
  const target = parseQuantity(goal.target);
  const unit = goal.unit.trim();
  /** Étapes retenues à l'enregistrement : une ligne laissée en blanc ne doit pas
   *  devenir une étape impossible à cocher. */
  const filledItems = items
    .map((i) => ({ ...i, label: sanitizeText(i.label, HABIT_NAME_MAX_LENGTH) }))
    .filter((i) => i.label.length > 0);

  const hasGoal = goal.mode === 'quantity' || isDuration;
  const every = rhythm.kind === 'every' ? parseQuantity(rhythm.every) : null;
  const intervalOk = every !== null && Number.isInteger(every) && every >= MIN_INTERVAL && every <= MAX_INTERVAL;
  const problems: Problems = {
    'habit-nom': name.length === 0 && 'Donne un nom à ton habitude.',
    'habit-jour-1': rhythm.kind === 'days' && days.length === 0 && 'Choisis au moins un jour.',
    'habit-intervalle':
      rhythm.kind === 'every' && !intervalOk && `Indique un nombre de jours entre ${MIN_INTERVAL} et ${MAX_INTERVAL}.`,
    'habit-prochaine': rhythm.kind === 'every' && rhythm.next < todayKey && 'Choisis aujourd’hui ou un jour à venir.',
    'habit-fin':
      endDate !== '' &&
      endDate !== habit?.endDate &&
      (endDate < todayKey
        ? 'Choisis aujourd’hui ou un jour à venir.'
        : rhythm.kind === 'every' && endDate < rhythm.next && 'La fin tombe avant la première fois.'),
    'habit-unit': goal.mode === 'quantity' && unit.length === 0 && 'Indique ce que tu comptes : pages, km, verres…',
    'habit-target':
      hasGoal && target === null && `Indique un nombre entre 0 et ${formatNumber(MAX_QUANTITY_VALUE)}.`,
    'habit-etape-1': goal.mode === 'steps' && filledItems.length === 0 && 'Donne un intitulé à au moins une étape.',
  };
  const form = useFormCheck(problems, (id) => {
    if (id !== 'habit-nom') setOpen(RHYTHM_FIELDS.includes(id) ? 'days' : 'goal');
  });

  const everyDay = days.length === 7;
  const frequency = ((): Frequency => {
    if (rhythm.kind === 'week') return { type: 'TIMES_PER_WEEK', times: rhythm.times };
    if (rhythm.kind === 'month') return { type: 'TIMES_PER_MONTH', times: rhythm.times };
    if (rhythm.kind === 'every') {
      const before = habit?.frequency;
      // Mêmes dates : le point de départ ne bouge pas, sinon l'habitude passerait pour modifiée.
      const same =
        before?.type === 'EVERY_N_DAYS' &&
        before.every === every &&
        rhythm.next === dayKey(nextDueDate(before, today)!);
      return same ? before : { type: 'EVERY_N_DAYS', every: every ?? 0, from: rhythm.next };
    }
    return everyDay ? { type: 'DAILY' } : { type: 'SPECIFIC_DAYS', days };
  })();
  const rhythmOk = RHYTHM_FIELDS.every((id) => !problems[id]);

  const measures = withMeasures(habitMeasures(name), [...measuresOf(initialGoal), ...measuresOf(goal)]);
  const otherMeasures = OTHER_HABIT_MEASURES.filter((m) => !measures.some((x) => x.unit === m.unit));
  const lower = target === null ? null : stepTarget(target, unit, -1);
  const higher = target === null ? 1 : stepTarget(target, unit, 1);

  const goalValue =
    goal.mode === 'check'
      ? 'Je coche'
      : goal.mode === 'steps'
        ? filledItems.length > 0 && `${filledItems.length} étape${filledItems.length > 1 ? 's' : ''}`
        : target !== null && unit !== '' && `${formatNumber(target)} ${unitFor(target, unit)}`;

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
    form.forget();
    // La suggestion touchée disparaît : sans cela, le focus se perdrait avec elle.
    nameRef.current?.focus();
  }

  const handleSubmit = () => form.submit(save);

  async function save() {
    // Demandé ici, dans la foulée du geste, et seulement pour un rappel nouveau.
    if (reminderTime && reminderTime !== habit?.reminderTime) void requestReminderPermission();

    const tracking: TrackingType =
      goal.mode === 'steps'
        ? { type: 'CHECKLIST', items: filledItems }
        : hasGoal
          ? { type: 'QUANTITY', unit, target: target!, inputMode: isDuration ? 'timer' : 'manual' }
          : { type: 'BOOLEAN' };
    await onSubmit({
      name,
      icon,
      color,
      frequency,
      tracking,
      // `undefined` explicite pour effacer la valeur en édition (Dexie retire la clé).
      category: sanitizeText(category, CATEGORY_MAX_LENGTH) || undefined,
      reminderTime: reminderTime || undefined,
      moment: moment === 'any' ? undefined : moment,
      endDate: endDate || undefined,
    });
  }

  /** Commun aux quatre lignes. Les mots lus dans la phrase quittent le nom : la
   *  ligne qu'ils ont remplie propose de les y remettre (« Lire 1984 pages »). */
  const section = (kind: Section) => ({
    open: open === kind,
    onToggle: () => setOpen(open === kind ? null : kind),
    words: phrase.found.filter((f) => f.kind === kind && manual[f.kind] === undefined).map((f) => f.words),
    onKeepWords: (words: string[]) => setIgnored((prev) => [...prev, ...words]),
    wordsGoTo: 'nom',
  });

  return (
    <div>
      <BackHeader title={habit ? "Modifier l'habitude" : 'Nouvelle habitude'} parent={parent ?? (privateSpace ? 'Espace privé' : "Aujourd'hui")} onBack={onCancel} />

      <div className={`${pageWidth} pb-6 pt-2 md:pt-8`}>
        <div
          className="mx-auto flex max-w-[640px] flex-col gap-5"
          onKeyDown={onEnterInField(() => void handleSubmit())}
        >
          <Field label={habit ? 'Nom' : 'Que veux-tu faire ?'} htmlFor="habit-nom" error={form.error('habit-nom')}>
            <input
              ref={nameRef}
              {...form.field('habit-nom')}
              value={text}
              maxLength={habit ? HABIT_NAME_MAX_LENGTH : PHRASE_MAX_LENGTH}
              onChange={(e) => handleText(e.target.value)}
              placeholder="ex. Lire 20 pages à 21h"
              autoComplete="off"
              // Champ déjà rempli : le clavier du téléphone cacherait les réglages.
              autoFocus={!base}
              className={`${inputClass} md:py-3 md:text-lg`}
            />
            {phrase.unsupported && (
              <p aria-live="polite" className="mt-2 text-sm text-ink">
                L’app ne sait pas encore suivre « {phrase.unsupported} ». Choisis plutôt des jours
                précis ou un nombre de fois par semaine ou par mois.
              </p>
            )}
          </Field>

          {!habit && text.trim() === '' && <TemplateSuggestions habits={allHabits} onPick={pickTemplate} />}

          {/* Rien à régler tant qu'il n'y a pas de nom. En haut, la ligne telle qu'elle
              sera une fois faite. */}
          {(name || habit) && (
            <section className="min-w-0 overflow-hidden rounded-card bg-surface">
              <div
                className="flex min-h-[76px] items-center gap-3.5 px-4 py-3 text-on-color transition-colors sm:px-5"
                style={{ background: color }}
              >
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-chip bg-on-color"
                  style={{ color }}
                >
                  <Icon name={icon} size={23} stroke={1.9} />
                </span>
                <div
                  data-testid="habit-apercu"
                  className="line-clamp-2 min-w-0 break-words text-lg font-extrabold leading-tight tracking-tight"
                >
                  {name}
                </div>
              </div>

              <Setting
                label="Rythme"
                value={
                  rhythmOk &&
                  [describeFrequency(frequency), endDate && describeEnd(endDate, todayKey)].filter(Boolean).join(', ')
                }
                {...section('days')}
              >
                <div role="group" aria-label="Quand" className="flex flex-wrap gap-1.5">
                  <Chip
                    label="Chaque jour"
                    active={everyDay}
                    onClick={() => set({ days: EVERY_DAY })}
                  />
                  <Chip
                    label="Jours fixes"
                    active={rhythm.kind === 'days' && !everyDay}
                    onClick={() => {
                      // Le retoucher ne doit pas vider les jours cochés.
                      if (rhythm.kind !== 'days' || everyDay) set({ days: { kind: 'days', days: [] } });
                    }}
                  />
                  <Chip
                    label="Par semaine"
                    active={rhythm.kind === 'week'}
                    onClick={() => rhythm.kind !== 'week' && set({ days: { kind: 'week', times: 3 } })}
                  />
                  <Chip
                    label="Par mois"
                    active={rhythm.kind === 'month'}
                    onClick={() => rhythm.kind !== 'month' && set({ days: { kind: 'month', times: 1 } })}
                  />
                  <Chip
                    label="Tous les X jours"
                    active={rhythm.kind === 'every'}
                    onClick={() =>
                      rhythm.kind !== 'every' && set({ days: { kind: 'every', every: '3', next: todayKey } })
                    }
                  />
                </div>
                {rhythm.kind === 'every' ? (
                  <div className="mt-4 flex flex-col gap-4">
                    <Field label="Tous les combien ?" htmlFor="habit-intervalle" error={form.error('habit-intervalle')}>
                      <NumberInput
                        {...form.field('habit-intervalle')}
                        value={rhythm.every}
                        onChange={(next) => set({ days: { ...rhythm, every: next } })}
                        unit="jours"
                        steps={{
                          lower: intervalOk && every > MIN_INTERVAL ? every - 1 : null,
                          higher: intervalOk ? (every < MAX_INTERVAL ? every + 1 : null) : MIN_INTERVAL,
                        }}
                      />
                    </Field>
                    <Field
                      label={habit ? 'Prochaine fois' : 'Première fois'}
                      htmlFor="habit-prochaine"
                      error={form.error('habit-prochaine')}
                    >
                      <input
                        {...form.field('habit-prochaine')}
                        type="date"
                        min={todayKey}
                        value={rhythm.next}
                        onChange={(e) => set({ days: { ...rhythm, next: e.target.value } })}
                        className={inputClass}
                      />
                    </Field>
                  </div>
                ) : rhythm.kind !== 'days' ? (
                  <>
                    <div className="mt-2 grid auto-cols-fr grid-flow-col gap-1.5">
                      {[...TIMES_CHOICES, ...(rhythm.times > 6 ? [rhythm.times] : [])].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => set({ days: { ...rhythm, times: n } })}
                          aria-label={`${n} fois par ${rhythm.kind === 'week' ? 'semaine' : 'mois'}`}
                          aria-pressed={n === rhythm.times}
                          className={`flex h-11 items-center justify-center rounded-chip text-base font-bold transition-colors ${
                            n === rhythm.times ? 'bg-ink text-frame' : 'bg-surface-2 text-muted hover:text-ink'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-muted">Les jours que tu veux.</p>
                  </>
                ) : (
                  !everyDay && (
                  <div className="mt-2 grid grid-cols-7 gap-1.5">
                    {WEEKDAYS_ORDERED.map((day) => {
                      const selected = days.includes(day);
                      return (
                        <button
                          key={day}
                          id={`habit-jour-${day}`}
                          type="button"
                          onClick={() =>
                            set({
                              days: { kind: 'days', days: selected ? days.filter((d) => d !== day) : [...days, day] },
                            })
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
                  )
                )}
                {form.error('habit-jour-1') && <FieldError>{form.error('habit-jour-1')}</FieldError>}

                <div className="mt-4">
                  <Field label="Dernier jour" optional htmlFor="habit-fin" error={form.error('habit-fin')}>
                    <div className="flex items-center gap-3">
                      <input
                        {...form.field('habit-fin')}
                        type="date"
                        min={todayKey}
                        value={endDate}
                        onChange={(e) => set({ end: e.target.value })}
                        className={inputClass}
                      />
                      {endDate && (
                        <button
                          type="button"
                          onClick={() => set({ end: '' })}
                          className="min-h-11 px-2 text-sm font-semibold text-muted hover:text-ink"
                        >
                          Enlever
                        </button>
                      )}
                    </div>
                  </Field>
                  {endDate && reminderTime && endNotice && <p className="mt-2 text-sm text-muted">{endNotice}</p>}
                </div>
              </Setting>

              <Setting label="Objectif" value={goalValue} {...section('goal')}>
                {/* Des réponses plutôt que des types de suivi : l'unité vient du nom. */}
                <div role="group" aria-label="Façon de compter" className="flex flex-wrap gap-1.5">
                  <Chip
                    label="Je coche"
                    active={goal.mode === 'check'}
                    onClick={() => set({ goal: { mode: 'check', target: '', unit: '' } })}
                  />
                  {measures.map((m) => (
                    <Chip
                      key={m.unit}
                      label={measureLabel(m.unit)}
                      active={hasGoal && !goal.other && goal.unit === m.unit}
                      onClick={() => set({ goal: goalFromMeasure(m) })}
                    />
                  ))}
                  <Chip
                    label="En étapes"
                    active={goal.mode === 'steps'}
                    onClick={() => set({ goal: { mode: 'steps', target: '', unit: '' } })}
                  />
                  <Chip
                    label="Autre"
                    active={goal.other === true}
                    onClick={() => {
                      if (!goal.other) set({ goal: { mode: 'quantity', target: '1', unit: '', other: true } });
                    }}
                  />
                </div>

                {goal.other && (
                  <div className="mt-4">
                    <Field label="Tu comptes quoi ?" htmlFor="habit-unit" error={form.error('habit-unit')}>
                      <input
                        {...form.field('habit-unit')}
                        value={goal.unit}
                        onChange={(e) => setGoal({ unit: e.target.value })}
                        placeholder="ex. exercices"
                        className={inputClass}
                      />
                    </Field>
                    <div role="group" aria-label="Unités courantes" className="mt-2 flex flex-wrap gap-1.5">
                      {otherMeasures.map((m) => (
                        <Chip
                          key={m.unit}
                          label={unitName(m.unit)}
                          active={false}
                          onClick={() => set({ goal: goalFromMeasure(m) })}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {hasGoal && (!goal.other || unit !== '') && (
                  <div className="mt-4">
                    <Field label="Combien ?" htmlFor="habit-target" error={form.error('habit-target')}>
                      <NumberInput
                        {...form.field('habit-target')}
                        value={goal.target}
                        onChange={(next) => setGoal({ target: next })}
                        unit={`${unitName(unit)} ${everyDay ? 'par jour' : 'à chaque fois'}`}
                        steps={{ lower, higher: higher !== null && higher <= MAX_QUANTITY_VALUE ? higher : null }}
                      />
                    </Field>
                    {isDuration && (
                      <p className="mt-2 text-sm text-muted">Un chronomètre t’attendra sur l’accueil.</p>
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
                    {form.error('habit-etape-1') && <FieldError>{form.error('habit-etape-1')}</FieldError>}
                  </div>
                )}
              </Setting>

              <Setting label="Moment de la journée" value={MOMENT_LABELS[moment]} {...section('moment')}>
                <select aria-label="Moment de la journée" value={moment} onChange={e => set({ moment: e.target.value as Moment })} className={inputClass}>
                  {Object.entries(MOMENT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <p className="mt-2 text-sm text-muted">Organise ta liste, sans déclencher de rappel.</p>
              </Setting>

              <Setting
                label="Rappel"
                value={reminderTime || 'Aucun'}
                // Dit même replié : on doit le savoir avant de créer l'habitude.
                note={
                  reminderTime &&
                  `Il ne s’affiche que si l’app est ouverte à cette heure-là. ${reminderNotice ?? ''}`
                }
                {...section('reminder')}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="time"
                    aria-label="Heure du rappel"
                    value={reminderTime}
                    onChange={(e) => set({ reminder: e.target.value })}
                    className={inputClass}
                  />
                  {reminderTime && (
                    <button
                      type="button"
                      onClick={() => set({ reminder: '' })}
                      className="min-h-11 px-2 text-sm font-semibold text-muted hover:text-ink"
                    >
                      Enlever
                    </button>
                  )}
                </div>
              </Setting>

              <Setting label="Icône, couleur, catégorie" value={category.trim()} {...section('look')}>
                <div className="flex flex-col gap-5">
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

                  <Field label="Catégorie" optional htmlFor="habit-categorie">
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
              </Setting>
            </section>
          )}

          {/* Archivage / suppression (édition uniquement) */}
          {habit && onArchive && (
            // Sans confirmation : le message d'arrivée permet de revenir en arrière.
            <button onClick={() => leave(() => void onArchive())} className={secondaryButton}>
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
      />

      {confirmDelete && habit && onDelete && (
        <DeleteHabitDialog habit={habit} privateSpace={!!privateSpace}
          onConfirm={async () => {await onDelete();setConfirmDelete(false);}}
          onCancel={() => setConfirmDelete(false)}/>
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
