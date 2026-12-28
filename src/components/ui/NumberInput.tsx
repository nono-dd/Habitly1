import type { ComponentProps } from 'react';
import { press, inputClass } from './kit.tsx';
import { Icon, type IconName } from './Icon.tsx';

interface NumberInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
  id: string;
  /** Texte tel que tapé : la virgule et les espaces sont compris à la lecture. */
  value: string;
  onChange: (value: string) => void;
  /** Toujours sous les yeux, à côté du nombre : dans le champ, elle partirait à la première frappe. */
  unit?: string;
  /** Valeurs suivantes des boutons − et +, pour les petits nombres ; `null` : on n'ira pas plus loin. */
  steps?: { lower: number | null; higher: number | null };
}

/** Saisie d'un nombre, la même partout. */
export function NumberInput({ value, onChange, unit, steps, className = '', ...input }: NumberInputProps) {
  const unitId = `${input.id}-unite`;
  const describedBy = [unit && unitId, input['aria-describedby']].filter(Boolean).join(' ');
  const typed = (n: number) => String(n).replace('.', ',');

  return (
    <div className={`flex min-w-0 items-center gap-2 ${className}`}>
      {steps && (
        <StepButton
          icon="minus"
          label="Diminuer"
          disabled={steps.lower === null}
          onClick={() => steps.lower !== null && onChange(typed(steps.lower))}
        />
      )}
      <span className={`relative flex min-w-0 ${steps ? '' : 'flex-1'}`}>
      <input
        inputMode="decimal"
        autoComplete="off"
        {...input}
        aria-describedby={describedBy || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} ${steps ? '!w-24 text-center !text-lg font-bold' : 'flex-1'} ${unit && !steps ? 'pr-[45%]' : ''}`}
      />
      {unit && !steps && (
        <span id={unitId} className="pointer-events-none absolute inset-y-0 right-4 flex max-w-[42%] items-center text-base text-muted">
          <span className="truncate">{unit}</span>
        </span>
      )}
      </span>
      {steps && (
        <StepButton
          icon="plus"
          label="Augmenter"
          disabled={steps.higher === null}
          onClick={() => steps.higher !== null && onChange(typed(steps.higher))}
        />
      )}
      {unit && steps && (
        <span id={unitId} className="min-w-0 max-w-[40%] break-words text-sm text-muted">
          {unit}
        </span>
      )}
    </div>
  );
}

function StepButton({
  icon,
  label,
  disabled,
  onClick,
}: {
  icon: IconName;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      disabled={disabled}
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-chip border border-control bg-surface text-ink ${press} hover:bg-hover disabled:border-line disabled:text-muted`}
    >
      <Icon name={icon} size={20} stroke={2.2} />
    </button>
  );
}
