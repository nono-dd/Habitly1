import type { ReactNode } from 'react';
import { Icon } from './Icon.tsx';

/**
 * Un réglage de formulaire : sa valeur sur une ligne, de quoi la changer dessous.
 * Partagé par les habitudes et les objectifs, pour que les deux se remplissent
 * de la même façon. L'appelant décide laquelle est ouverte.
 */
export function Setting({
  label,
  value,
  note,
  open,
  onToggle,
  words,
  onKeepWords,
  wordsGoTo,
  children,
}: {
  label: string;
  /** `false` quand il manque quelque chose ; '' quand il n'y a rien à dire. */
  value: string | false;
  note?: string;
  open: boolean;
  onToggle: () => void;
  /** Mots de la phrase qui ont rempli cette ligne : on peut les rendre au texte. */
  words: string[];
  onKeepWords: (words: string[]) => void;
  /** Où ils retournent : « nom », « titre ». */
  wordsGoTo: string;
  children: ReactNode;
}) {
  return (
    <div className="border-t border-line">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-base sm:px-5"
      >
        <span className="mr-auto font-semibold text-ink">{label}</span>{' '}
        <span className={`max-w-[65%] break-words text-right ${value === false ? 'text-ink' : 'text-muted'}`}>
          {value === false ? 'À compléter' : value}
        </span>
        <Icon
          name="chevronDown"
          size={18}
          stroke={2}
          className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {note && <p className="-mt-1 px-4 pb-3 text-sm text-muted sm:px-5">{note}</p>}
      {open && (
        <div role="group" aria-label={label} className="px-4 pb-5 pt-1 sm:px-5">
          {children}
          {words.length > 0 && (
            <button
              type="button"
              onClick={() => onKeepWords(words)}
              className="-mb-3 mt-2 min-h-11 text-left text-sm font-semibold text-muted underline underline-offset-4 hover:text-ink"
            >
              Garder « {words.join(' », « ')} » dans le {wordsGoTo}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
