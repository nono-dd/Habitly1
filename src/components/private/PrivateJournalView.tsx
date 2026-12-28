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
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { confirmSaved, useUndoDelete } from '../../hooks/useNotice.ts';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.ts';
import { useVault } from '../../hooks/useVault.tsx';
import { HabitPicker } from '../ui/HabitPicker.tsx';
import { EmptyState, Field, IconButton, inputClass, pageWidth, primaryButton } from '../ui/kit.tsx';
import { Waiting } from '../ui/Waiting.tsx';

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
  const form = useFormCheck({ 'journal-note': !text.trim() && 'Écris ta note avant de l’ajouter.' });
  // Ici et non dans la carte : elle disparaît avec sa note, et le message avec elle.
  const remove = useUndoDelete((id) => key ? deleteJournalEntry(key, id) : Promise.resolve(undefined), restoreJournalEntry, (n) =>
    n > 1 ? `${n} notes supprimées.` : 'Note supprimée.',
  );

  async function handleAdd() {
    if (!key) return;
    await addJournalEntry(key, text.trim(), linkedHabitId || undefined);
    setText('');
    setLinkedHabitId('');
    confirmSaved('Note ajoutée.');
  }

  return (
    <div className={`${pageWidth} flex flex-col gap-3 pb-8 pt-5 md:gap-4 xl:grid xl:grid-cols-[400px_minmax(0,1fr)] xl:items-start`}>
      <form
        noValidate
        className="flex flex-col gap-4 rounded-card bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(handleAdd);
        }}
      >
        <Field label="Nouvelle note" htmlFor="journal-note" error={form.error('journal-note')}>
          <textarea
            {...form.field('journal-note')}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            className={`${inputClass} resize-none`}
          />
        </Field>
        {habits.length > 0 && (
          <Field label="Habitude liée" optional>
            <HabitPicker
              id="journal-habitude"
              habits={habits}
              value={linkedHabitId}
              onChange={setLinkedHabitId}
              none="Aucune"
            />
          </Field>
        )}
        <button type="submit" className={`${primaryButton} w-full`}>
          Ajouter
        </button>
      </form>

      <div className="flex min-w-0 flex-col gap-3">
      {entries === undefined ? (
        <Waiting className="py-6" />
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
