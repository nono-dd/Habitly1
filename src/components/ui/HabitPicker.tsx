import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Habit } from '../../db/types.ts';
import { HabitTile } from './kit.tsx';

const row = 'flex min-h-14 w-full items-center gap-3 rounded-chip border px-3 py-2 text-left text-ink transition-colors';

/**
 * Choisir une habitude, partout dans la même liste illustrée. Le choix fait, elle se
 * replie sur lui : la suite du formulaire reste à portée, même avec vingt habitudes.
 */
export function HabitPicker({
  id,
  habits,
  value,
  onChange,
  none,
}: {
  /** Porté par ce qui doit recevoir le focus : la première ligne, ou le choix replié. */
  id: string;
  habits: readonly Habit[];
  /** Id de l'habitude choisie, '' sinon. */
  value: string;
  onChange: (habitId: string) => void;
  /** Choix facultatif : intitulé de « rien ». La liste est alors repliée d'emblée. */
  none?: string;
}) {
  const [open, setOpen] = useState(false);
  const summary = useRef<HTMLButtonElement>(null);
  const chosen = habits.find((h) => h.id === value);

  function pick(next: string) {
    // La ligne touchée disparaît : sans cela, le focus se perdrait avec elle.
    flushSync(() => {
      onChange(next);
      setOpen(false);
    });
    summary.current?.focus({ preventScroll: true });
  }

  if (!open && (chosen || none !== undefined)) {
    return (
      <button
        ref={summary}
        id={id}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        className={`${row} border-control bg-surface hover:border-ink`}
      >
        {chosen && <HabitTile habit={chosen} size={36} />}
        <span className="min-w-0 flex-1 text-base font-semibold">{chosen?.name ?? none}</span>
        <span className="text-base font-semibold text-action-link">
          {chosen ? 'Changer' : 'Choisir'}
        </span>
      </button>
    );
  }

  return (
    // Trois lignes et demie : la dernière, coupée, dit qu'il y en a d'autres.
    <div className="scrollarea -m-1 flex max-h-[236px] flex-col gap-2 overflow-y-auto p-1">
      {none !== undefined && (
        <button
          id={id}
          type="button"
          onClick={() => pick('')}
          aria-pressed={value === ''}
          className={`${row} shrink-0 ${value === '' ? 'border-action-primary bg-surface-2' : 'border-control bg-surface hover:border-ink'}`}
        >
          <span className="text-base font-semibold">{none}</span>
        </button>
      )}
      {habits.map((h, i) => {
        const selected = h.id === value;
        return (
          <button
            key={h.id}
            id={none === undefined && i === 0 ? id : undefined}
            type="button"
            onClick={() => pick(h.id)}
            aria-pressed={selected}
            className={`${row} shrink-0 ${selected ? 'border-action-primary bg-surface-2' : 'border-control bg-surface hover:border-ink'}`}
          >
            <HabitTile habit={h} size={36} />
            <span className="min-w-0 text-base font-semibold">{h.name}</span>
          </button>
        );
      })}
    </div>
  );
}
