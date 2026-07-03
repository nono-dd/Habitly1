import { useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, PrivateJournalEntry } from '../../db/types.ts';
import { usePrivateJournal, addJournalEntry, deleteJournalEntry } from '../../hooks/usePrivateJournal.ts';
import { useVault } from '../../hooks/useVault.tsx';
import { Icon } from '../ui/Icon.tsx';

interface PrivateJournalViewProps {
  habits: Habit[];
}

/** Journal privé : texte libre, éventuellement lié à une habitude privée. */
export function PrivateJournalView({ habits }: PrivateJournalViewProps) {
  const { key } = useVault();
  const entries = usePrivateJournal();
  const [text, setText] = useState('');
  const [linkedHabitId, setLinkedHabitId] = useState('');

  async function handleAdd() {
    if (!key || !text.trim()) return;
    await addJournalEntry(key, text.trim(), linkedHabitId || undefined);
    setText('');
    setLinkedHabitId('');
  }

  return (
    <div className="flex flex-col gap-3 px-5 pb-8 pt-[18px]">
      <div className="rounded-[18px] border border-line bg-surface p-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Écrire quelque chose…"
          rows={3}
          className="w-full resize-none rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-faint focus:border-accent"
        />
        {habits.length > 0 && (
          <select
            value={linkedHabitId}
            onChange={(e) => setLinkedHabitId(e.target.value)}
            className="mt-2.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink outline-none focus:border-accent"
          >
            <option value="">Aucune habitude liée</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        )}
        <button
          onClick={() => void handleAdd()}
          disabled={!text.trim()}
          className="mt-2.5 w-full rounded-xl bg-accent py-2.5 text-sm font-medium text-frame disabled:opacity-40"
        >
          Ajouter
        </button>
      </div>

      {entries === undefined ? (
        <p className="py-6 text-center text-sm text-faint">Chargement…</p>
      ) : entries.length === 0 ? (
        <div className="rounded-[18px] border border-dashed border-line py-12 text-center text-sm text-faint">
          Aucune note pour l'instant.
        </div>
      ) : (
        entries.map((entry) => <JournalEntryCard key={entry.id} entry={entry} habits={habits} />)
      )}
    </div>
  );
}

function JournalEntryCard({ entry, habits }: { entry: PrivateJournalEntry; habits: Habit[] }) {
  const linkedHabit = entry.habitId ? habits.find((h) => h.id === entry.habitId) : undefined;
  return (
    <div className="rounded-[18px] border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs text-faint">
          {format(new Date(entry.createdAt), 'd MMM yyyy · HH:mm', { locale: fr })}
          {linkedHabit ? ` · ${linkedHabit.name}` : ''}
        </div>
        <button
          onClick={() => void deleteJournalEntry(entry.id)}
          aria-label="Supprimer"
          className="shrink-0 text-faint hover:text-muted"
        >
          <Icon name="trash" size={14} stroke={1.7} />
        </button>
      </div>
      <p className="mt-1.5 whitespace-pre-wrap text-sm text-ink">{entry.text}</p>
    </div>
  );
}
