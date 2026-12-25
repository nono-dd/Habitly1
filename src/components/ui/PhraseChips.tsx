import { Icon } from './Icon.tsx';

/**
 * Ce que l'app a compris d'une phrase, mot pour mot. Un clic rend les mots au
 * texte : « Lire 1984 pages » peut être un titre.
 */
export function PhraseChips({
  words,
  onIgnore,
}: {
  words: readonly string[];
  onIgnore: (words: string) => void;
}) {
  if (words.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-muted">
      Compris :
      {words.map((w) => (
        <button
          key={w}
          type="button"
          onClick={() => onIgnore(w)}
          aria-label={`Ne pas interpréter « ${w} »`}
          className="flex min-h-9 items-center gap-1.5 rounded-full bg-surface-2 pl-3.5 pr-2.5 font-medium text-ink hover:opacity-80"
        >
          {w}
          <Icon name="x" size={14} stroke={2.2} className="text-muted" />
        </button>
      ))}
    </div>
  );
}
