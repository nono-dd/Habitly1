// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { leave, useUnsavedGuard } from './useUnsavedGuard.ts';
import { LeaveDialog } from '../components/ui/LeaveDialog.tsx';

function Formulaire({ modifie }: { modifie: boolean }) {
  useUnsavedGuard(modifie);
  return null;
}
const partir = vi.fn();
const essayer = () => act(() => leave(partir));
const cliquer = (nom: string) => act(async () => screen.getByRole('button', { name: nom }).click());
/** Le navigateur demande-t-il confirmation avant de fermer l'onglet ? */
const ongletRetenu = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

afterEach(() => {
  cleanup();
  partir.mockClear();
});

describe('quitter un formulaire', () => {
  it('sans changement, on part sans question', () => {
    render(<><Formulaire modifie={false} /><LeaveDialog /></>);
    expect(ongletRetenu()).toBe(false);
    essayer();
    expect(partir).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('modifié, on demande : « Rester » garde tout, « Quitter » part', async () => {
    render(<><Formulaire modifie /><LeaveDialog /></>);
    expect(ongletRetenu()).toBe(true);
    essayer();
    expect(document.activeElement?.textContent).toBe('Rester'); // un Entrée réflexe ne perd rien
    await cliquer('Rester');
    expect(partir).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();

    essayer();
    await cliquer('Quitter');
    expect(partir).toHaveBeenCalledTimes(1);
  });

  it('enregistré (donc démonté), il ne retient plus rien', () => {
    const { rerender } = render(<Formulaire modifie />);
    rerender(<></>);
    expect(ongletRetenu()).toBe(false);
    essayer();
    expect(partir).toHaveBeenCalledTimes(1);
  });
});
