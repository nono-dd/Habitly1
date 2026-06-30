import { useState } from 'react';
import type { Habit, Frequency, Weekday } from '../../db/types.ts';
import type { HabitDraft } from '../../hooks/useHabits.ts';
import {
  WEEKDAYS_ORDERED,
  WEEKDAY_INITIALS,
  describeFrequency,
} from '../../lib/frequency.ts';
import { tint } from '../../lib/color.ts';
import {
  HABIT_ICONS,
  HABIT_COLORS,
  DEFAULT_COLOR,
  DEFAULT_ICON,
} from '../../constants/habitOptions.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';

interface HabitFormProps {
  /** Habitude à éditer ; absent = création. */
  habit?: Habit;
  onSubmit: (draft: HabitDraft) => void | Promise<void>;
  onArchive?: () => void | Promise<void>;
  onCancel: () => void;
}

/** Écran plein page de création / édition d'une habitude (cf. design « Create »). */
export function HabitForm({ habit, onSubmit, onArchive, onCancel }: HabitFormProps) {
  const [name, setName] = useState(habit?.name ?? '');
  const [icon, setIcon] = useState<IconName>((habit?.icon as IconName) ?? DEFAULT_ICON);
  const [color, setColor] = useState(habit?.color ?? DEFAULT_COLOR);
  const [freqType, setFreqType] = useState<Frequency['type']>(
    habit?.frequency.type ?? 'DAILY',
  );
  const [days, setDays] = useState<Weekday[]>(
    habit?.frequency.type === 'SPECIFIC_DAYS' ? habit.frequency.days : [1, 3, 5],
  );

  const trimmed = name.trim();
  const isCustom = freqType === 'SPECIFIC_DAYS';
  const daysInvalid = isCustom && days.length === 0;
  const canSubmit = trimmed.length > 0 && !daysInvalid;

  const previewFreq: Frequency = isCustom ? { type: 'SPECIFIC_DAYS', days } : { type: 'DAILY' };

  function toggleDay(day: Weekday) {
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function handleSubmit() {
    if (!canSubmit) return;
    const frequency: Frequency = isCustom
      ? { type: 'SPECIFIC_DAYS', days }
      : { type: 'DAILY' };
    void onSubmit({ name: trimmed, icon, color, frequency });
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
          disabled={!canSubmit}
          className="px-2.5 py-2 text-[13px] font-semibold text-accent disabled:opacity-40"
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
            <div className="mt-0.5 text-xs text-faint">{describeFrequency(previewFreq)}</div>
          </div>
        </div>

        {/* Nom */}
        <Field label="Nom">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ex. Méditation du matin"
            autoFocus
            className="w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-[15px] text-ink outline-none placeholder:text-faint focus:border-accent"
          />
        </Field>

        {/* Icône */}
        <Field label="Icône">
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

        {/* Couleur */}
        <Field label="Couleur">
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

        {/* Fréquence */}
        <Field label="Fréquence">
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

        {/* Archivage (édition uniquement) */}
        {habit && onArchive && (
          <button
            onClick={() => void onArchive()}
            className="mt-2 flex items-center justify-center gap-2 rounded-xl border border-line py-3 text-sm font-medium text-muted hover:text-ink"
          >
            <Icon name="archive" size={16} />
            Archiver l’habitude
          </button>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2.5 text-[12.5px] font-semibold text-muted">{label}</div>
      {children}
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
