// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Habit, PrivateJournalEntry } from '../../db/types.ts';

/**
 * Journal privé — écrit sous clé de coffre, jamais sans elle. Les hooks
 * chiffrés sont remplacés (leur chiffrement a ses propres tests) : ce qui
 * compte ici est le câblage (pas d'écriture sans texte ni sans clé, l'entrée
 * liée à l'habitude choisie).
 */
const etat = vi.hoisted(() => ({ entries: [] as unknown[] }));
const ecrire = vi.hoisted(() => ({
  addJournalEntry: vi.fn(async () => {}),
  deleteJournalEntry: vi.fn(async (id: string) => ({ id })),
  restoreJournalEntry: vi.fn(async () => {}),
}));

vi.mock('../../hooks/usePrivateJournal.ts', () => ({
  usePrivateJournal: () => etat.entries,
  addJournalEntry: ecrire.addJournalEntry,
  deleteJournalEntry: ecrire.deleteJournalEntry,
  restoreJournalEntry: ecrire.restoreJournalEntry,
}));

const FAKE_KEY = {} as CryptoKey;
vi.mock('../../hooks/useVault.tsx', () => ({ useVault: () => ({ key: FAKE_KEY }) }));

import { PrivateJournalView } from './PrivateJournalView.tsx';
import { NoticeBar } from '../ui/NoticeBar.tsx';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Méditation',
  icon: 'sun',
  color: '#7C8BFF',
  frequency: { type: 'DAILY' },
  tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z',
  archived: false,
  activeTimerStartedAt: null,
  ...over,
});

function setTextarea(el: HTMLElement, value: string) {
  const textarea = el as HTMLTextAreaElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(textarea, value);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  ecrire.addJournalEntry.mockClear();
  ecrire.deleteJournalEntry.mockClear();
});
afterEach(cleanup);

describe('PrivateJournalView — ajout', () => {
  it('le bouton Ajouter est désactivé tant qu’aucun texte n’est saisi', () => {
    etat.entries = [];
    render(<PrivateJournalView habits={[]} />);
    expect(screen.getByText('Ajouter')).toHaveProperty('disabled', true);
  });

  it('écrit le texte sous la clé du coffre, lié à l’habitude choisie', async () => {
    etat.entries = [];
    render(<PrivateJournalView habits={[habit()]} />);

    setTextarea(screen.getByPlaceholderText('Écrire quelque chose…'), '  Belle journée  ');
    const select = screen.getByDisplayValue('Aucune habitude liée') as HTMLSelectElement;
    await act(async () => {
      const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value')!.set!;
      nativeSetter.call(select, 'h1');
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    await act(async () => {
      screen.getByText('Ajouter').click();
    });

    expect(ecrire.addJournalEntry).toHaveBeenCalledWith(FAKE_KEY, 'Belle journée', 'h1');
  });
});

describe('PrivateJournalView — entrées existantes', () => {
  it('affiche les entrées, supprime au clic sur la corbeille, et « Annuler » remet la note', async () => {
    const entry: PrivateJournalEntry = {
      id: 'e1',
      createdAt: '2026-08-10T09:00:00.000Z',
      text: 'Bonne séance',
    };
    etat.entries = [entry];
    render(<><PrivateJournalView habits={[]} /><NoticeBar /></>);

    expect(screen.getByText('Bonne séance')).toBeTruthy();

    await act(async () => {
      screen.getByLabelText('Supprimer').click();
    });
    expect(ecrire.deleteJournalEntry).toHaveBeenCalledWith('e1');
    // Le message ne répète pas le texte d'une note privée.
    expect(screen.getByRole('status').textContent).toBe('Note supprimée.Annuler');

    await act(async () => {
      screen.getByText('Annuler').click();
    });
    expect(ecrire.restoreJournalEntry).toHaveBeenCalledWith({ id: 'e1' });
  });
});
