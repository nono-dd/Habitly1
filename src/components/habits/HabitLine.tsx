import type { ReactNode } from 'react';
import type { Habit } from '../../db/types.ts';
import { describeTracking } from '../../lib/dayWords.ts';
import { describeFrequency } from '../../lib/frequency.ts';
import { Icon } from '../ui/Icon.tsx';
import { secondaryButton } from '../ui/kit.tsx';

/** Une habitude dans une liste de gestion : ce qu'elle est, sans rien à cocher. */
export function HabitLine({ habit, note, onOpen }: { habit: Habit; note?: string | undefined; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-16 w-full items-center gap-4 rounded-[20px] bg-surface px-4 py-2.5 text-left text-ink hover:bg-hover active:bg-pressed"
    >
      <Icon name={habit.icon} size={24} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-base font-bold leading-snug">{habit.name}</span>
        <span className="block text-sm leading-snug first-letter:uppercase">
          {[describeTracking(habit), describeFrequency(habit.frequency), note].filter(Boolean).join(' · ')}
        </span>
      </span>
      <Icon name="chevronRight" size={20} stroke={2} className="shrink-0" />
    </button>
  );
}

/** En pause ou archivée : à part, avec de quoi la faire revenir. */
export function AsideLine({ habit, note, action, onAction, onOpen, children }: {
  habit: Habit;
  note: string;
  action: string;
  onAction: () => void;
  onOpen?: () => void;
  children?: ReactNode;
}) {
  const text = (
    <>
      <span className="block break-words text-base font-bold leading-snug">{habit.name}</span>
      <span className="block text-sm leading-snug first-letter:uppercase">{note}</span>
    </>
  );
  return (
    <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 rounded-[20px] border border-control py-2 pl-4 pr-2 text-ink">
      <Icon name={habit.icon} size={24} className="shrink-0" />
      {onOpen ? (
        <button type="button" onClick={onOpen} className="min-h-11 min-w-0 flex-1 text-left hover:underline">{text}</button>
      ) : (
        <span className="min-w-0 flex-1">{text}</span>
      )}
      <span className="flex items-center">
        {children}
        <button type="button" aria-label={`${action} : ${habit.name}`} onClick={onAction} className={`${secondaryButton} !px-3.5`}>
          {action}
        </button>
      </span>
    </div>
  );
}
