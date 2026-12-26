// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { dismissLastingNotice, dismissNotice, showNotice, useUndoDelete } from './useNotice.ts';
import { NoticeBar } from '../components/ui/NoticeBar.tsx';

const remettre = vi.fn(async (_row: string) => {});
function Liste() {
  const supprimer = useUndoDelete<string>(
    async (id) => `ligne-${id}`,
    remettre,
    (n) => (n > 1 ? `${n} supprimées.` : 'Supprimée.'),
  );
  return ['a', 'b'].map((id) => (
    <button key={id} onClick={() => void supprimer(id)}>{`supprimer ${id}`}</button>
  ));
}
const cliquer = (nom: string) => act(async () => screen.getByRole('button', { name: nom }).click());

afterEach(() => {
  act(() => dismissNotice());
  cleanup();
  vi.useRealTimers();
  remettre.mockClear();
});

describe('message « Annuler »', () => {
  it('remet la ligne supprimée, puis s’efface', async () => {
    render(<><Liste /><NoticeBar /></>);
    await cliquer('supprimer a');
    expect(screen.getByRole('status').textContent).toContain('Supprimée.');
    await cliquer('Annuler');
    expect(remettre.mock.calls).toEqual([['ligne-a']]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('deux suppressions de suite se reprennent ensemble : aucune n’est perdue', async () => {
    render(<><Liste /><NoticeBar /></>);
    await cliquer('supprimer a');
    await cliquer('supprimer b');
    expect(screen.getByRole('status').textContent).toContain('2 supprimées.');
    await cliquer('Annuler');
    expect(remettre.mock.calls).toEqual([['ligne-b'], ['ligne-a']]);
  });

  it('un message fermé ne ressuscite pas avec la suppression suivante', async () => {
    render(<><Liste /><NoticeBar /></>);
    await cliquer('supprimer a');
    await cliquer('Masquer le message');
    await cliquer('supprimer b');
    await cliquer('Annuler');
    expect(remettre.mock.calls).toEqual([['ligne-b']]);
  });

  it('une suppression reste annulable sans limite de temps, mais pas sur un autre écran', async () => {
    vi.useFakeTimers();
    const { rerender } = render(<><Liste /><NoticeBar /></>);
    await cliquer('supprimer a');
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.queryByRole('status')).not.toBeNull();
    rerender(<><NoticeBar /></>);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('un message daté part après sa durée, et survit à un changement d’écran', () => {
    vi.useFakeTimers();
    render(<NoticeBar />);
    act(() => showNotice({ message: 'Objectif terminé.', seconds: 10 }));
    act(() => dismissLastingNotice());
    act(() => vi.advanceTimersByTime(9_000));
    expect(screen.getByText('Objectif terminé.')).toBeTruthy();
    act(() => vi.advanceTimersByTime(1_500));
    expect(screen.queryByText('Objectif terminé.')).toBeNull();
  });
});
