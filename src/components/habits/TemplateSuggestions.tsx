import { useMemo, useState } from 'react';
import type { Habit } from '../../db/types.ts';
import { HABIT_TEMPLATES, type HabitTemplate } from '../../constants/habitTemplates.ts';
import { plainText } from '../../constants/habitLooks.ts';
import { HabitTile } from '../ui/kit.tsx';

/** Proposés avant toute frappe : une façon de suivre et une famille différentes chacun. */
const FEATURED = ['eau', 'lecture', 'meditation', 'sport', 'coucher-tot', 'routine-matin'];

interface TemplateSuggestionsProps {
  habits: readonly Habit[] | undefined;
  onPick: (template: HabitTemplate) => void;
}

/**
 * Modèles proposés tant que le champ est vide : quelques idées, puis toutes. Un modèle dont l'habitude existe déjà, même
 * archivée, n'est pas proposé : le choisir créerait un doublon aux séries séparées.
 */
export function TemplateSuggestions({ habits, onPick }: TemplateSuggestionsProps) {
  const [showAll, setShowAll] = useState(false);

  const available = useMemo(() => {
    const taken = new Set((habits ?? []).map((h) => plainText(h.name.trim())));
    return HABIT_TEMPLATES.filter((t) => !taken.has(plainText(t.name)));
  }, [habits]);

  const shown = showAll ? available : available.filter((t) => FEATURED.includes(t.id));
  if (shown.length === 0) return null;

  return (
    <div role="group" aria-label="Idées d’habitudes" className="flex flex-wrap gap-2">
      {shown.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onPick(t)}
          className="flex min-h-11 items-center gap-2 rounded-chip bg-surface py-1.5 pl-1.5 pr-3.5 text-left text-sm font-semibold text-ink transition-shadow hover:shadow-[0_0_0_2px_var(--color-line)]"
        >
          <HabitTile habit={t} size={32} />
          {t.name}
        </button>
      ))}
      {!showAll && available.length > shown.length && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="min-h-11 rounded-chip px-3.5 text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink"
        >
          Voir les {available.length} idées
        </button>
      )}
    </div>
  );
}
