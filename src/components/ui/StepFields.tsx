import { flushSync } from 'react-dom';
import type { ChecklistItem } from '../../db/types.ts';
import { HABIT_NAME_MAX_LENGTH } from '../../lib/validation.ts';
import { focusField } from './a11y.ts';
import { Icon } from './Icon.tsx';
import { inputClass, secondaryButton } from './kit.tsx';

/** Liste d'étapes à intituler, une ligne chacune (habitude ou objectif). */
export function StepFields({
  items,
  onChange,
  onAdd,
  idPrefix,
}: {
  items: readonly ChecklistItem[];
  onChange: (items: ChecklistItem[]) => void;
  onAdd: () => void;
  /** Le champ n° 1 a pour id `<idPrefix>-1` : c'est lui qu'on vise en cas d'oubli. */
  idPrefix: string;
}) {
  /** Entrée passe à l'étape suivante, au besoin en l'ajoutant ; sur une ligne vide, elle
   *  laisse le formulaire se valider. */
  function handleEnter(e: React.KeyboardEvent, index: number) {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing || !items[index]?.label.trim()) return;
    e.preventDefault();
    e.stopPropagation();
    if (index === items.length - 1) flushSync(onAdd);
    focusField(`${idPrefix}-${index + 2}`);
  }

  return (
    <>
      {items.map((item, index) => (
        <div key={item.id} className="flex items-center gap-2">
          <label htmlFor={`${idPrefix}-${index + 1}`} className="w-5 shrink-0 text-center text-sm font-semibold text-muted">
            <span className="sr-only">Étape </span>
            {index + 1}
          </label>
          <input
            id={`${idPrefix}-${index + 1}`}
            value={item.label}
            maxLength={HABIT_NAME_MAX_LENGTH}
            onChange={(e) =>
              onChange(items.map((it) => (it.id === item.id ? { ...it, label: e.target.value } : it)))
            }
            onKeyDown={(e) => handleEnter(e, index)}
            className={`${inputClass} flex-1`}
          />
          <button
            type="button"
            onClick={() => onChange(items.filter((it) => it.id !== item.id))}
            // Le dernier champ ne se retire pas : sans aucune ligne, plus rien
            // n'offrirait de quoi en ressaisir une.
            disabled={items.length <= 1}
            aria-label={`Retirer l’étape ${index + 1}`}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-chip text-muted hover:text-danger disabled:opacity-30"
          >
            <Icon name="trash" size={18} />
          </button>
        </div>
      ))}
      <button type="button" onClick={onAdd} className={`${secondaryButton} text-sm`}>
        <Icon name="plus" size={15} stroke={2} />
        Ajouter une étape
      </button>
    </>
  );
}
