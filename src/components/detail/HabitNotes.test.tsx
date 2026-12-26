// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { HabitLog } from '../../db/types.ts';
import { HabitNotes } from './HabitNotes.tsx';

const today = new Date(2026, 7, 12);
const log = (date: string, note?: string): HabitLog => ({
  id: date, habitId: 'h', date, createdAt: '', ...(note ? { note } : {}),
});
afterEach(cleanup);

describe('HabitNotes', () => {
  it('les plus récentes d’abord, le reste à un geste, chacune ouvre son jour', () => {
    const ouvrir = vi.fn();
    const logs = ['2026-08-01', '2026-08-12', '2026-08-03', '2026-08-04', '2025-12-31'].map((d) => log(d, `note ${d}`));
    render(<HabitNotes logs={[...logs, log('2026-08-11')]} today={today} onOpenDay={ouvrir} />);
    expect(screen.getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      'Aujourd’huinote 2026-08-12',
      'mardi 4 aoûtnote 2026-08-04',
      'lundi 3 aoûtnote 2026-08-03',
      'samedi 1 aoûtnote 2026-08-01',
    ]);
    expect(screen.queryByRole('button', { name: 'Ajouter une note' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voir les 5 notes' }));
    fireEvent.click(screen.getByRole('button', { name: /31 décembre 2025/ }));
    expect(ouvrir).toHaveBeenCalledWith('2025-12-31');
  });

  it('sans note, propose d’écrire celle d’aujourd’hui', () => {
    const ouvrir = vi.fn();
    render(<HabitNotes logs={[]} today={today} onOpenDay={ouvrir} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une note' }));
    expect(ouvrir).toHaveBeenCalledWith('2026-08-12');
  });
});
