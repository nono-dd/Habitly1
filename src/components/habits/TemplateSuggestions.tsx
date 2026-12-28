import { useMemo, useState } from 'react';
import type { Habit } from '../../db/types.ts';
import { HABIT_TEMPLATES, type HabitTemplate } from '../../constants/habitTemplates.ts';
import { plainText } from '../../constants/habitLooks.ts';
import { describeFrequency } from '../../lib/frequency.ts';
import { formatNumber } from '../../lib/tracking.ts';
import { Icon } from '../ui/Icon.tsx';
import { linkButton } from '../ui/kit.tsx';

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
    <div role="group" aria-labelledby="exemples">
      <h2 id="exemples" className="mb-3 text-base font-bold text-ink">Ou pars d’un exemple</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {shown.map((t) => (
          <Example key={t.id} icon={t.icon} name={t.name} detail={describe(t)} onPick={() => onPick(t)} />
        ))}
      </div>
      {!showAll && available.length > shown.length && (
        <button type="button" onClick={() => setShowAll(true)} className={`${linkButton} mt-1`}>
          Voir les {available.length} exemples
        </button>
      )}
    </div>
  );
}

/** « 20 pages par jour », « 3 étapes, dimanche » : ce que le modèle règle. */
function describe({ tracking: t, frequency }: HabitTemplate): string {
  const daily = frequency.type === 'DAILY';
  const what =
    t.type === 'QUANTITY' ? `${formatNumber(t.target)} ${t.unit}` : t.type === 'CHECKLIST' ? `${t.items.length} étapes` : '';
  if (daily) return what ? `${what} par jour` : 'Tous les jours';
  return [what, describeFrequency(frequency)].filter(Boolean).join(', ');
}

/** Premier lancement : quatre phrases complètes, comme on les écrirait soi-même. */
const FIRST = [
  { icon: 'book', name: 'Lire', detail: '10 pages par jour', phrase: 'Lire 10 pages chaque jour' },
  { icon: 'sun', name: 'Méditer', detail: '5 min par jour', phrase: 'Méditer 5 min chaque jour' },
  { icon: 'activity', name: 'Marcher', detail: '20 min par jour', phrase: 'Marcher 20 min chaque jour' },
  { icon: 'dumbbell', name: 'Faire du sport', detail: '3 jours par semaine', phrase: 'Faire du sport 3 jours par semaine' },
];

export function FirstExamples({ onPick }: { onPick: (phrase: string) => void }) {
  return (
    <div role="group" aria-labelledby="exemples">
      <h2 id="exemples" className="mb-3 text-base font-bold text-ink">Ou pars d’un exemple</h2>
      <div className="grid grid-cols-2 gap-2">
        {FIRST.map((e) => <Example key={e.name} {...e} onPick={() => onPick(e.phrase)} />)}
      </div>
    </div>
  );
}

function Example({ icon, name, detail, onPick }: { icon: string; name: string; detail: string; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-label={name}
      onClick={onPick}
      className="flex min-h-[68px] min-w-0 items-center gap-3 rounded-[20px] bg-surface px-3 py-2.5 text-left text-ink hover:bg-hover active:bg-pressed"
    >
      <Icon name={icon} size={22} className="shrink-0" />
      <span className="min-w-0">
        <span className="block break-words text-base font-bold leading-snug">{name}</span>
        <span className="block text-sm leading-snug">{detail}</span>
      </span>
    </button>
  );
}
