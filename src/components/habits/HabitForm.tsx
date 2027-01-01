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
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import {
  sanitizeText,
  parseQuantity,
  HABIT_NAME_MAX_LENGTH,
  CATEGORY_MAX_LENGTH,
  MAX_QUANTITY_VALUE,
} from '../../lib/validation.ts';
import {
  WEEKDAYS_ORDERED,
  dayKey,
  describeEnd,
  nextDueDate,
  quotaOf,
} from '../../lib/frequency.ts';
import { parseHabitPhrase, type FoundKind, type HabitPhrase } from '../../lib/habitPhrase.ts';
import { formatSeconds, isTimer, roundsOf } from '../../lib/timer.ts';
import { formatNumber } from '../../lib/tracking.ts';
import { categoryColor } from '../../constants/categoryColors.ts';
import { guessLook } from '../../constants/habitLooks.ts';
import {
  HABIT_ICONS,
  ICON_NAMES,
  CATEGORY_SUGGESTIONS,
} from '../../constants/habitOptions.ts';
import {
  OTHER_HABIT_MEASURES,
  habitMeasures,
  obviousMeasure,
  unitName,
  withMeasures,
  type Measure,
} from '../../constants/measures.ts';
import type { HabitTemplate } from '../../constants/habitTemplates.ts';
import { isDesktop } from '../../lib/desktop.ts';
import { requestReminderPermission } from '../../lib/notify.ts';
import { MOMENT_LABELS, type Moment } from '../../lib/moments.ts';
import { onEnterInField } from '../ui/a11y.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import {
  BackHeader,
  Chip,
  Field,
  FieldError,
  FormActions,
  Segmented,
  inputClass,
  linkButton,
  pageWidth,
  primaryButton,
} from '../ui/kit.tsx';
import { NumberInput } from '../ui/NumberInput.tsx';
import { Setting } from '../ui/Setting.tsx';
import { StepFields } from '../ui/StepFields.tsx';
import { FirstExamples, TemplateSuggestions } from './TemplateSuggestions.tsx';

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
  /** Séance en intervalles, telle que tapée : la cible s'en déduit. */
  intervals?: IntervalDraft;
}

type SpanDraft = { value: string; unit: 'min' | 's' };
interface IntervalDraft {
  work: SpanDraft;
  rest: SpanDraft;
  rounds: string;
}

const spanFrom = (seconds: number): SpanDraft =>
  seconds % 60 === 0 ? { value: typed(seconds / 60), unit: 'min' } : { value: typed(seconds), unit: 's' };

/** En secondes, ou `null` si ce n'en est pas une durée. */
function secondsOf({ value, unit }: SpanDraft): number | null {
  const n = parseQuantity(value);
  const seconds = n === null ? 0 : Math.round(n * (unit === 'min' ? 60 : 1));
  return seconds > 0 && seconds <= MAX_SPAN ? seconds : null;
}
/** Une phase d'effort ou de repos dure au plus trois heures. */
const MAX_SPAN = 3 * 3600;
const MAX_ROUNDS = 99;
const FIRST_INTERVALS: IntervalDraft = { work: { value: '5', unit: 'min' }, rest: { value: '1', unit: 'min' }, rounds: '5' };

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
    ...(isTimer(tracking) && tracking.intervals
      ? {
          intervals: {
            work: spanFrom(tracking.intervals.work),
            rest: spanFrom(tracking.intervals.rest),
            rounds: String(roundsOf(tracking, tracking.intervals)),
          },
        }
      : {}),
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
    goal.mode === 'steps' ? items.map((i) => i.label.trim()).filter(Boolean) : [goal.target, goal.unit, goal.intervals],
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

const MAX_TIMES = { week: 7, month: 31 } as const;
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
type Section = 'reminder' | 'look' | 'moment' | 'end';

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
  privateSpace?: boolean;
  onCancel: () => void;
  /** Premier lancement : l'étape 2 sur 2, qu'on peut passer. */
  first?: { onBack: () => void };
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
export function HabitForm({ habit, template, reminderNotice, endNotice, onSubmit, onCancel, privateSpace, parent, first }: HabitFormProps) {
  const [model, setModel] = useState(habit ? undefined : template);
  const base = habit ?? model;

  const [text, setText] = useState(base?.name ?? '');
  /** Mots que l'utilisateur ne veut pas voir interprétés. */
  const [ignored, setIgnored] = useState<string[]>(() => wordsFoundIn(model?.name ?? ''));
  const [manual, setManual] = useState<Manual>({});
  const [items, setItems] = useState(() => stepsFromTracking(base?.tracking));
  const [open, setOpen] = useState<Section | null>(null);
  const [otherRhythms, setOtherRhythms] = useState(false);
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
  const plan = isDuration ? goal.intervals : undefined;
  const work = plan && secondsOf(plan.work);
  const rest = plan && secondsOf(plan.rest);
  const typedRounds = plan ? parseQuantity(plan.rounds) : null;
  const rounds = typedRounds !== null && Number.isInteger(typedRounds) && typedRounds <= MAX_ROUNDS ? typedRounds : null;
  /** Effort de toute la séance, en secondes : c'est lui, et pas le repos, que vise la journée. */
  const effort = work && rounds ? work * rounds : null;
  const target = !plan ? parseQuantity(goal.target) : effort && (effort % 60 ? effort : effort / 60);
  const unit = !plan ? goal.unit.trim() : effort && effort % 60 ? 's' : 'min';
  /** Étapes retenues à l'enregistrement : une ligne laissée en blanc ne doit pas
   *  devenir une étape impossible à cocher. */
  const filledItems = items
    .map((i) => ({ ...i, label: sanitizeText(i.label, HABIT_NAME_MAX_LENGTH) }))
    .filter((i) => i.label.length > 0);

  const hasGoal = goal.mode === 'quantity' || isDuration;
  const every = rhythm.kind === 'every' ? parseQuantity(rhythm.every) : null;
  const intervalOk = every !== null && Number.isInteger(every) && every >= MIN_INTERVAL && every <= MAX_INTERVAL;
  const problems: Problems = {
    'habit-nom': name.length === 0 && (habit ? 'Écris le nom de l’habitude.' : 'Décris ton habitude, par exemple « Lire 20 pages chaque jour ».'),
    'habit-jour-1': rhythm.kind === 'days' && days.length === 0 && 'Choisis au moins un jour.',
    'habit-fois':
      (rhythm.kind === 'week' || rhythm.kind === 'month') &&
      !(Number.isInteger(rhythm.times) && rhythm.times >= 1 && rhythm.times <= MAX_TIMES[rhythm.kind]) &&
      `Indique un nombre de jours entre 1 et ${MAX_TIMES[rhythm.kind]}.`,
    'habit-intervalle':
      rhythm.kind === 'every' && !intervalOk && `Indique un nombre de jours entre ${MIN_INTERVAL} et ${MAX_INTERVAL}.`,
    'habit-prochaine': rhythm.kind === 'every' && rhythm.next < todayKey && 'Choisis aujourd’hui ou un jour à venir.',
    'habit-fin':
      endDate !== '' &&
      endDate !== habit?.endDate &&
      (endDate < todayKey
        ? 'Choisis aujourd’hui ou un jour à venir.'
        : rhythm.kind === 'every' && endDate < rhythm.next && 'La fin tombe avant la première fois.'),
    'habit-unit': goal.mode === 'quantity' && unit.length === 0 && 'Choisis une unité : pages, km, verres…',
    'habit-target':
      hasGoal && !plan && target === null && `Indique un nombre entre 0 et ${formatNumber(MAX_QUANTITY_VALUE)}.`,
    'habit-effort': !!plan && !work && 'Indique une durée d’effort, de trois heures au plus.',
    'habit-repos': !!plan && !rest && 'Indique une durée de repos, de trois heures au plus.',
    'habit-series': !!plan && !rounds && `Indique un nombre de séries entre 1 et ${MAX_ROUNDS}.`,
    'habit-etape-1': goal.mode === 'steps' && filledItems.length === 0 && 'Donne un intitulé à au moins une étape.',
  };
  const form = useFormCheck(problems, (id) => {
    if (id === 'habit-fin') setOpen('end');
  });

  const everyDay = days.length === 7;
  const frequency = ((): Frequency => {
    if (rhythm.kind === 'week') return rhythm.times === 7 ? { type: 'DAILY' } : { type: 'TIMES_PER_WEEK', times: rhythm.times };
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

  const measures = withMeasures(habitMeasures(name), [...measuresOf(initialGoal), ...measuresOf(goal)]);
  const known = [...measures, ...OTHER_HABIT_MEASURES.filter((m) => !measures.some((x) => x.unit === m.unit))];
  const units = known.filter((m) => m.mode === 'quantity');
  const durations = known.filter((m) => m.mode === 'duration');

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
          ? { type: 'QUANTITY', unit, target: target!, inputMode: isDuration ? 'timer' : 'manual', ...(work && rest ? { intervals: { work, rest } } : {}) }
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

  /** Les mots lus dans la phrase quittent le nom ; ce qu'ils ont rempli propose de les y remettre. */
  const keepWords = (kind: FoundKind) => {
    const words = phrase.found.filter((f) => f.kind === kind && manual[f.kind] === undefined).map((f) => f.words);
    return (
      words.length > 0 && (
        <button type="button" onClick={() => setIgnored((prev) => [...prev, ...words])} className={linkButton}>
          Garder « {words.join(' », « ')} » dans le nom
        </button>
      )
    );
  };
  /** Les options, repliées : une seule s'ouvre à la fois. */
  const section = (kind: Section) => ({
    open: open === kind,
    onToggle: () => setOpen(open === kind ? null : kind),
    words: kind === 'reminder' && manual.reminder === undefined ? phrase.found.filter((f) => f.kind === 'reminder').map((f) => f.words) : [],
    onKeepWords: (words: string[]) => setIgnored((prev) => [...prev, ...words]),
    wordsGoTo: 'nom',
  });

  const tile = (selected: boolean) =>
    `flex min-h-12 min-w-0 items-center justify-center rounded-chip text-sm font-semibold ${
      selected ? 'bg-action-primary text-on-action-primary' : 'bg-surface-2 text-ink hover:bg-pressed'
    }`;
  const times = rhythm.kind === 'week' || rhythm.kind === 'month' ? rhythm.times : 0;
  const parentName = parent ?? (privateSpace ? 'Espace privé' : 'Aujourd’hui');
  const title = first ? 'Par quoi tu commences ?' : habit ? 'Modifier l’habitude' : privateSpace ? 'Nouvelle habitude privée' : 'Nouvelle habitude';

  return (
    <div>
      {first ? (
        <BackHeader title={title} onBack={first.onBack}>
          <span className="text-base font-semibold">2 sur 2</span>
        </BackHeader>
      ) : (
        <BackHeader
          title={title}
          parent={parentName}
          onBack={onCancel}
          look={!habit ? 'fermer' : privateSpace ? 'nuit' : 'bande'}
        />
      )}

      <div className={`${pageWidth} pb-3 pt-5 md:pt-8`}>
        <div
          className="mx-auto flex max-w-[640px] flex-col gap-6"
          onKeyDown={onEnterInField(() => void handleSubmit())}
        >
          {habit && (
            <p className="-mb-1 text-base text-muted">
              Les changements comptent à partir d’aujourd’hui. Ton historique ne change pas.
            </p>
          )}
          <Field label={habit ? 'Nom de l’habitude' : 'Décris ton habitude'} htmlFor="habit-nom" error={form.error('habit-nom')}>
            <input
              ref={nameRef}
              {...form.field('habit-nom')}
              value={text}
              maxLength={habit ? HABIT_NAME_MAX_LENGTH : PHRASE_MAX_LENGTH}
              onChange={(e) => handleText(e.target.value)}
              autoComplete="off"
              // Champ déjà rempli : le clavier du téléphone cacherait les réglages.
              autoFocus={!base && !first}
              data-premier-champ={!base && !first ? '' : undefined}
              className={inputClass}
            />
            {!habit && name !== '' && name !== text.trim() && (
              <p className="mt-2 text-sm text-muted">
                Elle s’appellera « <span data-testid="habit-apercu">{name}</span> ».
              </p>
            )}
            {phrase.unsupported && (
              <p aria-live="polite" className="mt-2 text-sm text-ink">
                L’app ne sait pas encore suivre « {phrase.unsupported} ». Choisis plutôt des jours
                précis ou un nombre de jours par semaine ou par mois.
              </p>
            )}
          </Field>

          {first && text.trim() === '' && <FirstExamples onPick={handleText} />}
          {!first && !habit && text.trim() === '' && <TemplateSuggestions habits={allHabits} onPick={pickTemplate} />}

          {/* Rien à régler tant qu'il n'y a pas de nom. */}
          {(name || habit) && (
            <>
              <Field label="Quels jours ?">
                {rhythm.kind === 'days' ? (
                  <>
                    <Chip label="Tous les jours" active={everyDay} onClick={() => set({ days: everyDay ? { kind: 'days', days: [] } : EVERY_DAY })} />
                    <div className="mt-2.5 grid grid-cols-7 gap-1.5">
                      {WEEKDAYS_ORDERED.map((day) => {
                        const selected = !everyDay && days.includes(day);
                        return (
                          <button
                            key={day}
                            id={`habit-jour-${day}`}
                            type="button"
                            onClick={() =>
                              set({
                                days: {
                                  kind: 'days',
                                  days: everyDay ? [day] : selected ? days.filter((d) => d !== day) : [...days, day],
                                },
                              })
                            }
                            aria-label={DAY_LABELS[day]}
                            aria-pressed={selected}
                            className={tile(selected)}
                          >
                            {DAY_LABELS[day].slice(0, 3)}
                          </button>
                        );
                      })}
                    </div>
                    {form.error('habit-jour-1') && <FieldError>{form.error('habit-jour-1')}</FieldError>}
                  </>
                ) : rhythm.kind === 'every' ? (
                  <div className="flex flex-col gap-4">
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
                ) : (
                  <Field
                    label={rhythm.kind === 'week' ? 'Jours par semaine' : 'Jours par mois'}
                    hint={`Tu choisis lesquels au fil ${rhythm.kind === 'week' ? 'de la semaine' : 'du mois'}`}
                    htmlFor="habit-fois"
                    error={form.error('habit-fois')}
                  >
                    <NumberInput
                      {...form.field('habit-fois')}
                      value={times ? String(times).replace('.', ',') : ''}
                      onChange={(next) => set({ days: { ...rhythm, times: parseQuantity(next) ?? 0 } })}
                      steps={{
                        lower: times > 1 ? times - 1 : null,
                        higher: times < MAX_TIMES[rhythm.kind] ? times + 1 : null,
                      }}
                    />
                  </Field>
                )}
                <div className="mt-1 flex flex-wrap gap-x-6">
                  {rhythm.kind !== 'days' && (
                    <button type="button" className={linkButton} onClick={() => set({ days: EVERY_DAY })}>Choisir les jours</button>
                  )}
                  {rhythm.kind === 'days' && (
                    <button type="button" className={linkButton} onClick={() => set({ days: { kind: 'week', times: 3 } })}>
                      Plutôt un nombre de jours par semaine
                    </button>
                  )}
                  {otherRhythms ? (
                    <>
                      {rhythm.kind !== 'month' && (
                        <button type="button" className={linkButton} onClick={() => set({ days: { kind: 'month', times: 1 } })}>
                          Un nombre de jours par mois
                        </button>
                      )}
                      {rhythm.kind !== 'every' && (
                        <button type="button" className={linkButton} onClick={() => set({ days: { kind: 'every', every: '3', next: todayKey } })}>
                          Tous les X jours
                        </button>
                      )}
                    </>
                  ) : (
                    <button type="button" className={linkButton} onClick={() => setOtherRhythms(true)}>Un autre rythme</button>
                  )}
                  {keepWords('days')}
                </div>
              </Field>

              <Field label="Que veux-tu suivre ?">
                <Segmented
                  label="Mode de suivi"
                  options={GOAL_MODES}
                  value={goal.mode}
                  onChange={(mode) => {
                    if (mode === goal.mode) return;
                    if (mode === 'quantity') set({ goal: goalFromMeasure(units[0]!) });
                    else if (mode === 'duration') set({ goal: goalFromMeasure(durations[0]!) });
                    else set({ goal: { mode, target: '', unit: '' } });
                  }}
                />

                {goal.mode === 'quantity' && (
                  <div className="mt-4 grid grid-cols-[2fr_3fr] items-start gap-3">
                    <Field label="Quantité" htmlFor="habit-target" error={form.error('habit-target')}>
                      <NumberInput {...form.field('habit-target')} value={goal.target} onChange={(next) => setGoal({ target: next })} />
                    </Field>
                    <Field label="Unité" htmlFor={goal.other ? 'habit-unit-liste' : 'habit-unit'} error={goal.other ? undefined : form.error('habit-unit')}>
                      <select
                        {...(goal.other ? { id: 'habit-unit-liste' } : form.field('habit-unit'))}
                        value={goal.other ? 'autre' : goal.unit}
                        onChange={(e) => {
                          const picked = units.find((m) => m.unit === e.target.value);
                          set({ goal: picked ? goalFromMeasure(picked) : { ...goal, unit: '', other: true } });
                        }}
                        className={inputClass}
                      >
                        {units.map((m) => <option key={m.unit} value={m.unit}>{unitName(m.unit)}</option>)}
                        <option value="autre">Autre unité…</option>
                      </select>
                    </Field>
                    {goal.other && (
                      <div className="col-span-2">
                        <Field label="Ton unité" htmlFor="habit-unit" error={form.error('habit-unit')}>
                          <input
                            {...form.field('habit-unit')}
                            value={goal.unit}
                            onChange={(e) => setGoal({ unit: e.target.value })}
                            placeholder="ex. exercices"
                            className={inputClass}
                          />
                        </Field>
                      </div>
                    )}
                  </div>
                )}

                {plan && (
                  <div className="mt-4 flex flex-col gap-4">
                    {([['work', 'Effort', 'habit-effort'], ['rest', 'Repos', 'habit-repos']] as const).map(([part, label, id]) => (
                      <Field key={part} label={label} htmlFor={id} error={form.error(id)}>
                        <div className="grid grid-cols-[2fr_3fr] gap-3">
                          <NumberInput
                            {...form.field(id)}
                            value={plan[part].value}
                            onChange={(value) => setGoal({ intervals: { ...plan, [part]: { ...plan[part], value } } })}
                          />
                          <select
                            aria-label={`Unité, ${label.toLowerCase()}`}
                            value={plan[part].unit}
                            onChange={(e) => setGoal({ intervals: { ...plan, [part]: { ...plan[part], unit: e.target.value as SpanDraft['unit'] } } })}
                            className={inputClass}
                          >
                            <option value="min">minutes</option>
                            <option value="s">secondes</option>
                          </select>
                        </div>
                      </Field>
                    ))}
                    <Field label="Répétitions" htmlFor="habit-series" error={form.error('habit-series')}>
                      <NumberInput
                        {...form.field('habit-series')}
                        value={plan.rounds}
                        onChange={(value) => setGoal({ intervals: { ...plan, rounds: value } })}
                        unit="séries"
                        steps={{
                          lower: rounds && rounds > 1 ? rounds - 1 : null,
                          higher: rounds ? (rounds < MAX_ROUNDS ? rounds + 1 : null) : 1,
                        }}
                      />
                    </Field>
                    {effort && rest && rounds && (
                      <p role="status" className="text-sm text-muted">
                        Séance de {formatSeconds(effort + rest * (rounds - 1))}, dont {formatSeconds(effort)} d’effort. Seul l’effort compte dans ton total.
                      </p>
                    )}
                    <button
                      type="button"
                      className={`${linkButton} -mt-2 self-start`}
                      onClick={() => {
                        const { intervals: _, ...simple } = goal;
                        set({ goal: target ? { ...simple, target: typed(target), unit } : simple });
                      }}
                    >
                      Revenir à une durée simple
                    </button>
                  </div>
                )}

                {isDuration && !plan && (
                  <div className="mt-4 max-w-[240px]">
                    <Field label="Durée" htmlFor="habit-target" error={form.error('habit-target')}>
                      <NumberInput
                        {...form.field('habit-target')}
                        value={goal.target}
                        onChange={(next) => setGoal({ target: next })}
                        unit={unitName(unit)}
                      />
                    </Field>
                    {durations.length > 1 && (
                      <button
                        type="button"
                        className={linkButton}
                        onClick={() => set({ goal: goalFromMeasure(durations.find((m) => m.unit !== unit)!) })}
                      >
                        Compter en {unitName(durations.find((m) => m.unit !== unit)!.unit)}
                      </button>
                    )}
                    <button type="button" className={linkButton} onClick={() => setGoal({ intervals: FIRST_INTERVALS })}>
                      Alterner effort et repos
                    </button>
                  </div>
                )}

                {goal.mode === 'steps' ? (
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
                ) : (
                  <button type="button" className={`${linkButton} mr-5`} onClick={() => set({ goal: { mode: 'steps', target: '', unit: '' } })}>
                    Plutôt des étapes à cocher
                  </button>
                )}
                {keepWords('goal')}
              </Field>

              {!first && (
                <section aria-label="Options" className="min-w-0 overflow-hidden rounded-card bg-surface [&>div:first-child]:border-t-0">
              <Setting
                label="Rappel"
                value={reminderTime || 'Aucun'}
                // Dit même replié : on doit le savoir avant de créer l'habitude.
                note={
                  reminderTime &&
                  `${isDesktop ? 'Il s’affiche même fenêtre fermée, tant que Hability est près de l’horloge.' : 'Il ne s’affiche que si l’app est ouverte à cette heure-là.'} ${reminderNotice ?? ''}`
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

              <Setting label="Moment de la journée" value={MOMENT_LABELS[moment]} {...section('moment')}>
                <select aria-label="Moment de la journée" value={moment} onChange={e => set({ moment: e.target.value as Moment })} className={inputClass}>
                  {Object.entries(MOMENT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                <p className="mt-2 text-sm text-muted">Organise ta liste, sans déclencher de rappel.</p>
              </Setting>

                  <Setting label="Dernier jour" value={endDate ? describeEnd(endDate, todayKey) : 'Aucun'} {...section('end')}>
                  <Field label="Dernier jour" htmlFor="habit-fin" error={form.error('habit-fin')}>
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
                  </Setting>
              <Setting label="Icône et catégorie" value={category.trim()} {...section('look')}>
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
                              selected ? 'bg-action-primary text-on-action-primary' : 'bg-surface-2 text-ink hover:bg-pressed'
                            }`}
                          >
                            <Icon name={option} size={22} stroke={1.9} />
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
                          dot={categoryColor(c)}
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
            </>
          )}

        </div>
      </div>

      {first ? (
        <div className={`${pageWidth} flex flex-col items-center gap-2 pb-8 pt-3`}>
          <button type="button" onClick={() => void handleSubmit()} className={`${primaryButton} w-full max-w-[640px]`}>Enregistrer</button>
          <button type="button" onClick={onCancel} className={linkButton}>Passer</button>
        </div>
      ) : (
        <FormActions label="Enregistrer" onSubmit={() => void handleSubmit()} onCancel={onCancel} />
      )}

    </div>
  );
}

const GOAL_MODES: { value: GoalDraft['mode']; label: string }[] = [
  { value: 'check', label: 'Fait / non fait' },
  { value: 'quantity', label: 'Quantité' },
  { value: 'duration', label: 'Durée' },
];

const DAY_LABELS: Record<Weekday, string> = {
  1: 'Lundi',
  2: 'Mardi',
  3: 'Mercredi',
  4: 'Jeudi',
  5: 'Vendredi',
  6: 'Samedi',
  0: 'Dimanche',
};
