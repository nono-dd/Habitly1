import { useMemo, useState } from 'react';
import type { Habit } from '../../db/types.ts';
import { HABIT_TEMPLATES, type HabitTemplate } from '../../constants/habitTemplates.ts';
import { plainText } from '../../constants/habitLooks.ts';
import { HabitTile } from '../ui/kit.tsx';

/** Proposés avant toute frappe : une façon de suivre et une famille différentes chacun. */
const FEATURED = ['eau', 'lecture', 'meditation', 'sport', 'coucher-tot', 'routine-matin'];
const MAX_MATCHES = 4;

interface TemplateSuggestionsProps {
  /** Texte en cours de frappe ; `null` = un modèle vient d'être choisi, ne rien proposer. */
  query: string | null;
  habits: readonly Habit[] | undefined;
  onPick: (template: HabitTemplate) => void;
}

/**
 * Modèles proposés sous le champ : quelques idées tant qu'il est vide, puis ceux
 * qui ressemblent à ce qu'on tape. Un modèle dont l'habitude existe déjà, même
 * archivée, n'est pas proposé : le choisir créerait un doublon aux séries séparées.
 */
export function TemplateSuggestions({ query, habits, onPick }: TemplateSuggestionsProps) {
  const [showAll, setShowAll] = useState(false);

  const available = useMemo(() => {
    const taken = new Set((habits ?? []).map((h) => plainText(h.name.trim())));
    return HABIT_TEMPLATES.filter((t) => !taken.has(plainText(t.name)));
  }, [habits]);

  if (query === null) return null;

  const typed = plainText(query.trim());
  const empty = typed === '';
  const shown = empty
    ? showAll
      ? available
      : available.filter((t) => FEATURED.includes(t.id))
    : typed.length < 2
      ? []
      : available
          .filter((t) => plainText(`${t.name} ${t.category}`).split(/[\s’']+/).some((w) => w.startsWith(typed)) ||
            plainText(t.name).includes(typed))
          .slice(0, MAX_MATCHES);

  if (shown.length === 0) return null;

  return (
    <div role="group" aria-label="Idées d’habitudes" className="flex flex-wrap gap-2">
      {shown.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => {
            setShowAll(false);
            onPick(t);
          }}
          className="flex min-h-11 items-center gap-2 rounded-chip bg-surface py-1.5 pl-1.5 pr-3.5 text-left text-sm font-semibold text-ink transition-shadow hover:shadow-[0_0_0_2px_var(--color-line)]"
        >
          <HabitTile habit={t} size={32} />
          {t.name}
        </button>
      ))}
      {empty && !showAll && available.length > shown.length && (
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
