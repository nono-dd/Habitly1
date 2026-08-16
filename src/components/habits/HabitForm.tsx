import { useMemo, useState } from 'react';
import type { Habit, Frequency, Weekday, TrackingType, ChecklistItem } from '../../db/types.ts';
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
import { tint } from '../../lib/color.ts';
import { formatNumber } from '../../lib/tracking.ts';
import {
  HABIT_ICONS,
  HABIT_COLORS,
  DEFAULT_COLOR,
  DEFAULT_ICON,
  UNIT_SUGGESTIONS,
  CATEGORY_SUGGESTIONS,
  FIELD_COLOR,
} from '../../constants/habitOptions.ts';
import type { HabitTemplate } from '../../constants/habitTemplates.ts';
import { requestReminderPermission } from '../../hooks/useReminders.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

/** Étape vierge. Id tiré tout de suite (et non à l'enregistrement) : il sert
 *  déjà de clé de liste React pendant la saisie, et doit donc survivre au
 *  réordonnancement des champs comme aux frappes. */
function newItem(): ChecklistItem {
  return { id: crypto.randomUUID(), label: '' };
}

interface HabitFormProps {
  /** Habitude à éditer ; absent = création. */
  habit?: Habit;
  /** Valeurs de départ en création (modèle choisi dans la galerie, cf.
   *  `HabitTemplateGallery`). Ignoré en édition — `habit` prime toujours. */
  template?: HabitTemplate;
  onSubmit: (draft: HabitDraft) => void | Promise<void>;
  onArchive?: () => void | Promise<void>;
  /** Suppression définitive (édition uniquement, cf. `deleteHabit`). */
  onDelete?: () => void | Promise<void>;
  onCancel: () => void;
}

/** Écran plein page de création / édition d'une habitude (cf. design « Create »). */
export function HabitForm({ habit, template, onSubmit, onArchive, onDelete, onCancel }: HabitFormProps) {
  /* Source des valeurs initiales : l'habitude en édition, sinon le modèle
     éventuel, sinon rien (création vierge). `Habit` et `HabitTemplate` partagent
     exactement les champs lus ci-dessous — d'où un seul objet plutôt qu'un
     `??` répété à chaque état. Valeurs de DÉPART uniquement : une fois monté, le
     formulaire ne resuit plus cette source (les états ci-dessous font foi). */
  const base = habit ?? template;
  const [name, setName] = useState(base?.name ?? '');
  const [icon, setIcon] = useState<IconName>((base?.icon as IconName) ?? DEFAULT_ICON);
  const [color, setColor] = useState(base?.color ?? DEFAULT_COLOR);
  const [freqType, setFreqType] = useState<Frequency['type']>(
    base?.frequency.type ?? 'DAILY',
  );
  const [days, setDays] = useState<Weekday[]>(
    base?.frequency.type === 'SPECIFIC_DAYS' ? base.frequency.days : [1, 3, 5],
  );

  const baseTracking = base?.tracking;
  const [trackingType, setTrackingType] = useState<TrackingType['type']>(
    baseTracking?.type ?? 'BOOLEAN',
  );
  const [unit, setUnit] = useState(baseTracking?.type === 'QUANTITY' ? baseTracking.unit : '');
  const [target, setTarget] = useState(
    baseTracking?.type === 'QUANTITY' ? String(baseTracking.target) : '',
  );
  const [inputMode, setInputMode] = useState<'manual' | 'timer'>(
    baseTracking?.type === 'QUANTITY' ? baseTracking.inputMode : 'manual',
  );
  const [timerUnit, setTimerUnit] = useState<'min' | 's'>(
    baseTracking?.type === 'QUANTITY' && baseTracking.unit === 's' ? 's' : 'min',
  );
  /* Étapes d'une CHECKLIST. Les ids existants sont CONSERVÉS à l'édition : ce
     sont eux que les check-ins passés mémorisent (cf. `HabitLog.checkedItems`),
     en regénérer effacerait l'historique de ce qui a été coché. Une étape
     nouvellement ajoutée reçoit donc un id neuf, les autres gardent le leur. */
  const [items, setItems] = useState<ChecklistItem[]>(() =>
    baseTracking?.type === 'CHECKLIST' && baseTracking.items.length > 0
      ? baseTracking.items.map((i) => ({ ...i }))
      : [newItem(), newItem()],
  );
  const [category, setCategory] = useState(base?.category ?? '');
  const [reminderTime, setReminderTime] = useState(habit?.reminderTime ?? '');
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  /** Le message « nom requis » n'apparaît qu'après une tentative d'envoi ou une
   *  sortie du champ : reprocher un champ vide avant toute frappe est hostile. */
  const [nameTouched, setNameTouched] = useState(false);

  // Catégories proposées : la liste prédéfinie, complétée par celles déjà
  // utilisées sur d'autres habitudes (les personnalisées restent à un tap).
  const allHabits = useAllHabits();
  const categoryChips = useMemo(() => {
    const used = new Set<string>();
    for (const h of allHabits ?? []) if (h.category) used.add(h.category);
    const extras = [...used]
      .filter((c) => !CATEGORY_SUGGESTIONS.includes(c))
      .sort((a, b) => a.localeCompare(b, 'fr'));
    return [...CATEGORY_SUGGESTIONS, ...extras];
  }, [allHabits]);

  const trimmed = sanitizeText(name, HABIT_NAME_MAX_LENGTH);
  const isCustom = freqType === 'SPECIFIC_DAYS';
  const daysInvalid = isCustom && days.length === 0;

  const isQuantity = trackingType === 'QUANTITY';
  const isChecklist = trackingType === 'CHECKLIST';
  const isTimer = isQuantity && inputMode === 'timer';
  // Bornée par lib/validation : nombre fini, > 0 et ≤ MAX_QUANTITY_VALUE.
  const targetNum = parseQuantity(target) ?? NaN;
  const quantityInvalid =
    isQuantity && (!(isTimer || unit.trim().length > 0) || !Number.isFinite(targetNum));

  /** Étapes retenues à l'enregistrement : les libellés vides sont écartés (une
   *  ligne laissée en blanc ne doit pas devenir une étape impossible à cocher). */
  const filledItems = items
    .map((i) => ({ ...i, label: sanitizeText(i.label, HABIT_NAME_MAX_LENGTH) }))
    .filter((i) => i.label.length > 0);
  const checklistInvalid = isChecklist && filledItems.length === 0;

  const canSubmit = trimmed.length > 0 && !daysInvalid && !quantityInvalid && !checklistInvalid;
  const nameMissing = nameTouched && trimmed.length === 0;

  const previewFreq: Frequency = isCustom ? { type: 'SPECIFIC_DAYS', days } : { type: 'DAILY' };

  function toggleDay(day: Weekday) {
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function handleSubmit() {
    // Bouton laissé actif : un « Enregistrer » grisé sans explication ne dit pas
    // ce qui manque (et n'est ni focalisable ni annoncé). On valide au clic et on
    // affiche les messages.
    if (!canSubmit) {
      setNameTouched(true);
      document.getElementById('habit-nom')?.focus();
      return;
    }
    const frequency: Frequency = isCustom
      ? { type: 'SPECIFIC_DAYS', days }
      : { type: 'DAILY' };
    const tracking: TrackingType = isQuantity
      ? { type: 'QUANTITY', unit: isTimer ? timerUnit : unit.trim(), target: targetNum, inputMode }
      : isChecklist
        ? { type: 'CHECKLIST', items: filledItems }
        : { type: 'BOOLEAN' };
    // `undefined` explicite pour effacer la valeur en édition (Dexie retire la clé).
    void onSubmit({
      name: trimmed,
      icon,
      color,
      frequency,
      tracking,
      category: sanitizeText(category, CATEGORY_MAX_LENGTH) || undefined,
      reminderTime: reminderTime || undefined,
    });
  }

  return (
    <div>
      {/* En-tête collant */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line-soft bg-frame/85 px-3.5 py-4 backdrop-blur-xl">
        <button
          onClick={onCancel}
          aria-label="Retour"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="chevronLeft" size={22} stroke={1.8} />
        </button>
        <div className="text-[15px] font-medium text-ink">
          {habit ? 'Modifier l’habitude' : 'Nouvelle habitude'}
        </div>
        <button
          onClick={handleSubmit}
          aria-disabled={!canSubmit}
          className={`px-2.5 py-2 text-[13px] font-semibold text-accent ${canSubmit ? '' : 'opacity-40'}`}
        >
          Enregistrer
        </button>
      </header>

      <div className="flex flex-col gap-[22px] px-5 pb-8 pt-[22px]">
        {/* Aperçu live */}
        <div className="flex items-center gap-3.5 rounded-[18px] border border-line bg-surface p-4">
          <span
            className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-[15px]"
            style={{ background: tint(color), color }}
          >
            <Icon name={icon} size={24} />
          </span>
          <div className="min-w-0">
            <div className={`text-base font-medium ${trimmed ? 'text-ink' : 'text-faint'}`}>
              {trimmed || 'Nom de l’habitude'}
            </div>
            <div className="mt-0.5 text-xs text-faint">
              {describeFrequency(previewFreq)}
              {isQuantity && Number.isFinite(targetNum) && targetNum > 0
                ? ` · Objectif ${formatNumber(targetNum)} ${isTimer ? 'min' : unit.trim() || '?'}`
                : ''}
            </div>
          </div>
        </div>

        {/* Nom */}
        <Field label="Nom" htmlFor="habit-nom" icon="user" color={FIELD_COLOR.identity}>
          <input
            id="habit-nom"
            value={name}
            maxLength={HABIT_NAME_MAX_LENGTH}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => setNameTouched(true)}
            placeholder="ex. Méditation du matin"
            autoFocus
            aria-invalid={nameMissing}
            aria-describedby={nameMissing ? 'habit-nom-erreur' : undefined}
            className={`w-full rounded-xl border bg-surface px-3.5 py-3 text-[15px] text-ink outline-none placeholder:text-faint ${
              nameMissing ? 'border-[#E0709A]' : 'border-line focus:border-accent'
            }`}
          />
          <div className="mt-1.5 flex items-center justify-between">
            {nameMissing ? (
              <p id="habit-nom-erreur" role="alert" className="text-xs text-[#E0709A]">
                Donne un nom à ton habitude.
              </p>
            ) : (
              <span />
            )}
            <span className="font-mono text-[10.5px] text-faint">
              {name.length}/{HABIT_NAME_MAX_LENGTH}
            </span>
          </div>
        </Field>

        <Section title="Apparence">
          <Field label="Icône" icon="sparkles" color={FIELD_COLOR.appearance}>
            <div className="grid grid-cols-8 gap-2">
              {HABIT_ICONS.map((name) => {
                const selected = name === icon;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setIcon(name)}
                    aria-pressed={selected}
                    className="flex aspect-square items-center justify-center rounded-xl border transition-colors"
                    style={{
                      background: selected ? tint(DEFAULT_COLOR, 0.16) : 'var(--color-surface)',
                      borderColor: selected ? 'var(--color-accent)' : 'var(--color-line)',
                    }}
                  >
                    <Icon name={name} size={20} color={selected ? '#7C8BFF' : '#8A8E98'} />
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Couleur" icon="sparkles" color={FIELD_COLOR.appearance}>
            <div className="flex gap-3">
              {HABIT_COLORS.map((c) => {
                const selected = c === color;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Couleur ${c}`}
                    aria-pressed={selected}
                    className="h-[34px] w-[34px] rounded-full"
                    style={{
                      background: c,
                      boxShadow: selected ? `0 0 0 2px var(--color-frame), 0 0 0 4px ${c}` : 'none',
                    }}
                  />
                );
              })}
            </div>
          </Field>
        </Section>

        <Section title="Fréquence & suivi">
          <Field label="Fréquence" icon="calendar" color={FIELD_COLOR.schedule}>
          <div className="mb-3.5 flex rounded-xl border border-line bg-surface p-[3px]">
            <SegItem label="Tous les jours" active={!isCustom} onClick={() => setFreqType('DAILY')} />
            <SegItem label="Jours précis" active={isCustom} onClick={() => setFreqType('SPECIFIC_DAYS')} />
          </div>
          {isCustom && (
            <div className="flex justify-between gap-[7px]">
              {WEEKDAYS_ORDERED.map((day) => {
                const selected = days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    aria-pressed={selected}
                    className="flex aspect-square max-w-[44px] flex-1 items-center justify-center rounded-[11px] border text-[13px] font-medium transition-colors"
                    style={{
                      color: selected ? 'var(--color-frame)' : 'var(--color-muted)',
                      background: selected ? 'var(--color-accent)' : 'var(--color-surface)',
                      borderColor: selected ? 'var(--color-accent)' : 'var(--color-line)',
                    }}
                  >
                    {WEEKDAY_INITIALS[day]}
                  </button>
                );
              })}
            </div>
          )}
          {daysInvalid && (
            <p className="mt-2 text-xs text-[#E0709A]">Sélectionne au moins un jour.</p>
          )}
          </Field>

          <Field label="Type de suivi" icon="target" color={FIELD_COLOR.tracking}>
          <div className="mb-3.5 flex rounded-xl border border-line bg-surface p-[3px]">
            <SegItem
              label="Fait / pas fait"
              active={trackingType === 'BOOLEAN'}
              onClick={() => setTrackingType('BOOLEAN')}
            />
            <SegItem label="Valeur chiffrée" active={isQuantity} onClick={() => setTrackingType('QUANTITY')} />
            <SegItem label="Étapes" active={isChecklist} onClick={() => setTrackingType('CHECKLIST')} />
          </div>

          {isChecklist && (
            <div className="flex flex-col gap-2">
              <p className="text-[11.5px] leading-relaxed text-faint">
                La journée est validée quand toutes les étapes sont cochées.
              </p>
              {items.map((item, index) => (
                <div key={item.id} className="flex items-center gap-2">
                  <input
                    value={item.label}
                    maxLength={HABIT_NAME_MAX_LENGTH}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((it) => (it.id === item.id ? { ...it, label: e.target.value } : it)),
                      )
                    }
                    placeholder={`Étape ${index + 1}`}
                    aria-label={`Étape ${index + 1}`}
                    className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((it) => it.id !== item.id))}
                    // Le dernier champ ne se retire pas : une checklist sans
                    // aucune ligne n'offrirait plus de quoi en ressaisir une.
                    disabled={items.length <= 1}
                    aria-label={`Retirer l’étape ${index + 1}`}
                    className="shrink-0 p-1.5 text-faint hover:text-[#E0709A] disabled:opacity-30 disabled:hover:text-faint"
                  >
                    <Icon name="trash" size={15} stroke={1.7} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, newItem()])}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-2.5 text-[13px] font-medium text-muted hover:border-accent hover:text-ink"
              >
                <Icon name="plus" size={15} stroke={2} />
                Ajouter une étape
              </button>
              {checklistInvalid && (
                <p className="text-xs text-[#E0709A]">Donne un intitulé à au moins une étape.</p>
              )}
            </div>
          )}

          {isQuantity && (
            <div className="flex flex-col gap-3.5">
              <div className="flex rounded-xl border border-line bg-surface p-[3px]">
                <SegItem
                  label="Saisie manuelle"
                  active={inputMode === 'manual'}
                  onClick={() => setInputMode('manual')}
                />
                <SegItem
                  label="Chronomètre"
                  active={inputMode === 'timer'}
                  onClick={() => setInputMode('timer')}
                />
              </div>

              <div className="flex gap-3">
                {!isTimer && (
                  <div className="flex-1">
                    <label className="mb-1.5 block text-xs text-faint" htmlFor="habit-unit">
                      Unité
                    </label>
                    <input
                      id="habit-unit"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="ex. L, km, pages"
                      className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
                    />
                  </div>
                )}
                <div className={isTimer ? 'flex-1' : 'w-28 shrink-0'}>
                  <label className="mb-1.5 block text-xs text-faint" htmlFor="habit-target">
                    Objectif {isTimer ? `(${timerUnit === 's' ? 'secondes' : 'minutes'})` : 'par jour'}
                  </label>
                  <input
                    id="habit-target"
                    inputMode="decimal"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder={isTimer ? (timerUnit === 's' ? '30' : '10') : '2'}
                    className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
                  />
                </div>
                {isTimer && (
                  <div className="w-36 shrink-0">
                    <span className="mb-1.5 block text-xs text-faint">Unité du chrono</span>
                    <div className="flex rounded-xl border border-line bg-surface p-[3px]">
                      <SegItem label="min" active={timerUnit === 'min'} onClick={() => setTimerUnit('min')} />
                      <SegItem label="sec" active={timerUnit === 's'} onClick={() => setTimerUnit('s')} />
                    </div>
                  </div>
                )}
              </div>
              {!isTimer && (
                <div className="flex flex-wrap gap-1.5">
                  {UNIT_SUGGESTIONS.map((u) => (
                    <UnitChip key={u} label={u} active={unit.trim() === u} onClick={() => setUnit(u)} />
                  ))}
                </div>
              )}
              {quantityInvalid && (
                <p className="text-xs text-[#E0709A]">
                  {isTimer
                    ? `Indique un objectif entre 0 et ${MAX_QUANTITY_VALUE.toLocaleString('fr-FR')}.`
                    : `Indique une unité et un objectif entre 0 et ${MAX_QUANTITY_VALUE.toLocaleString('fr-FR')}.`}
                </p>
              )}
            </div>
          )}
          </Field>
        </Section>

        <Section title="Organisation">
          <Field label="Catégorie (optionnel)" htmlFor="habit-categorie" icon="layers" color={FIELD_COLOR.organize}>
            <input
              id="habit-categorie"
              value={category}
              maxLength={CATEGORY_MAX_LENGTH}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="ex. Santé, Sport, Esprit"
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {categoryChips.map((c) => (
                <UnitChip
                  key={c}
                  label={c}
                  active={category.trim() === c}
                  onClick={() => setCategory(category.trim() === c ? '' : c)}
                />
              ))}
            </div>
          </Field>

          <Field label="Rappel quotidien (optionnel)" htmlFor="habit-rappel" icon="bell" color={FIELD_COLOR.schedule}>
            <div className="flex items-center gap-3">
              <input
                id="habit-rappel"
                type="time"
                value={reminderTime}
                onChange={(e) => {
                  setReminderTime(e.target.value);
                  // Demande la permission dans la foulée du geste utilisateur.
                  if (e.target.value) void requestReminderPermission();
                }}
                className="rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent [color-scheme:dark]"
              />
              {reminderTime ? (
                <button
                  type="button"
                  onClick={() => setReminderTime('')}
                  className="text-xs font-medium text-faint hover:text-muted"
                >
                  Désactiver
                </button>
              ) : (
                <span className="text-xs text-faint">Aucun rappel</span>
              )}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-faint">
              Notification à l’heure choisie si l’app est ouverte et l’habitude pas encore faite
              (pas de serveur : rien ne peut partir appli fermée).
            </p>
          </Field>
        </Section>

        {/* Archivage / suppression (édition uniquement) */}
        {habit && onArchive && (
          <button
            onClick={() => setConfirmArchive(true)}
            className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-line py-3 text-sm font-medium text-muted hover:text-ink"
          >
            <Icon name="archive" size={16} />
            Archiver l’habitude
          </button>
        )}
        {habit && onDelete && (
          <button
            onClick={() => setConfirmDelete(true)}
            className="flex items-center justify-center gap-2 rounded-xl border border-[#E0709A]/40 py-3 text-sm font-medium text-[#E0709A] hover:bg-[#E0709A]/10"
          >
            <Icon name="trash" size={16} />
            Supprimer définitivement
          </button>
        )}
      </div>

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

/**
 * Intitulé d'un champ. Avec `htmlFor` (champ à contrôle unique) c'est un vrai
 * `<label>` : le lecteur d'écran annonce l'intitulé, et cliquer dessus donne le
 * focus. Sans (groupes de boutons — icônes, couleurs, jours), un `<label>` serait
 * invalide : on nomme alors le groupe via `role="group"` + `aria-labelledby`.
 *
 * `icon`/`color` : pastille de catégorie (cf. FIELD_COLOR) devant l'intitulé —
 * optionnelle, tous les champs n'en ont pas besoin (ex. les champs libres à
 * l'intérieur d'une `Section` déjà nommée n'en tirent rien de plus).
 */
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

/** Regroupe des champs apparentés sous un même encart bordé — repère visuel
 *  dans un formulaire qui, sinon, s'égrène en une seule longue liste. */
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

function UnitChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
        active ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  );
}
