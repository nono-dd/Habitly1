import { useState } from 'react';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, PrivateJournalEntry } from '../../db/types.ts';
import {
  usePrivateJournal,
  addJournalEntry,
  deleteJournalEntry,
  restoreJournalEntry,
} from '../../hooks/usePrivateJournal.ts';
import { useUndoDelete } from '../../hooks/useNotice.ts';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { useVault } from '../../hooks/useVault.tsx';
import { EmptyState, IconButton, inputClass, pageWidth, primaryButton } from '../ui/kit.tsx';

interface PrivateJournalViewProps {
  habits: Habit[];
}

/** Journal privé : texte libre, éventuellement lié à une habitude privée. */
export function PrivateJournalView({ habits }: PrivateJournalViewProps) {
  const { key } = useVault();
  const entries = usePrivateJournal();
  const [text, setText] = useState('');
  const [linkedHabitId, setLinkedHabitId] = useState('');

  useUnsavedGuard(text.trim() !== '');
  // Ici et non dans la carte : elle disparaît avec sa note, et le message avec elle.
  const remove = useUndoDelete(deleteJournalEntry, restoreJournalEntry, (n) =>
    n > 1 ? `${n} notes supprimées.` : 'Note supprimée.',
  );

  async function handleAdd() {
    if (!key || !text.trim()) return;
    await addJournalEntry(key, text.trim(), linkedHabitId || undefined);
    setText('');
    setLinkedHabitId('');
  }

  return (
    <div className={`${pageWidth} flex flex-col gap-3 pb-8 pt-5 md:gap-4 xl:grid xl:grid-cols-[400px_minmax(0,1fr)] xl:items-start`}>
      <div className="rounded-card bg-surface p-4">
        <textarea
          aria-label="Nouvelle note"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Écrire quelque chose…"
          rows={3}
          className={`${inputClass} resize-none`}
        />
        {habits.length > 0 && (
          <select
            aria-label="Habitude liée"
            value={linkedHabitId}
            onChange={(e) => setLinkedHabitId(e.target.value)}
            className={`${inputClass} mt-3`}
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
          className={`${primaryButton} mt-3 w-full`}
        >
          Ajouter
        </button>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
      {entries === undefined ? (
        <p className="py-6 text-center text-base text-muted">Chargement…</p>
      ) : entries.length === 0 ? (
        <EmptyState>Aucune note pour l'instant.</EmptyState>
      ) : (
        entries.map((entry) => (
          <JournalEntryCard key={entry.id} entry={entry} habits={habits} onDelete={() => void remove(entry.id)} />
        ))
      )}
      </div>
    </div>
  );
}

function JournalEntryCard({
  entry,
  habits,
  onDelete,
}: {
  entry: PrivateJournalEntry;
  habits: Habit[];
  onDelete: () => void;
}) {
  const linkedHabit = entry.habitId ? habits.find((h) => h.id === entry.habitId) : undefined;
  return (
    <div className="rounded-card bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="pt-2.5 text-sm text-muted">
          {format(new Date(entry.createdAt), "d MMM yyyy 'à' HH:mm", { locale: fr })}
          {linkedHabit ? `, ${linkedHabit.name}` : ''}
        </div>
        <IconButton
          icon="trash"
          label="Supprimer"
          onClick={onDelete}
          className="-mr-2 text-faint hover:text-danger"
        />
      </div>
      <p className="mt-1 whitespace-pre-wrap text-base text-ink">{entry.text}</p>
    </div>
  );
}
