// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, waitFor } from '@testing-library/react';
import { useBackButton, useBackLayer } from './useBackButton.ts';

/** Le bouton retour contre le véritable historique de jsdom, `popstate` compris. */
function Feuille({ onClose }: { onClose: () => void }) {
  useBackLayer(onClose);
  return null;
}
function App({ depth, onBack, feuilles = [] }: { depth: number; onBack: () => void; feuilles?: (() => void)[] }) {
  useBackButton(depth, onBack);
  return feuilles.map((f, i) => <Feuille key={i} onClose={f} />);
}
const position = () => (history.state as { appNav?: number } | null)?.appNav ?? 0;
const attendre = (n: number) => waitFor(() => expect(position()).toBe(n));

afterEach(async () => {
  cleanup();
  if (position() > 0) {
    history.go(-position());
    await attendre(0);
  }
});

describe('useBackButton', () => {
  it('à la racine, une feuille ouverte se ferme au lieu de quitter l’app', async () => {
    const onBack = vi.fn();
    const fermer = vi.fn();
    const { rerender } = render(<App depth={0} onBack={onBack} feuilles={[fermer]} />);
    await attendre(1);

    history.back();
    await waitFor(() => expect(fermer).toHaveBeenCalledTimes(1));
    expect(onBack).not.toHaveBeenCalled();
    rerender(<App depth={0} onBack={onBack} />);
    await attendre(0);
  });

  it('ferme les feuilles une à une, la dernière ouverte d’abord, puis remonte d’un écran', async () => {
    const onBack = vi.fn();
    const [dessous, dessus] = [vi.fn(), vi.fn()];
    const { rerender } = render(<App depth={1} onBack={onBack} feuilles={[dessous, dessus]} />);
    await attendre(3);

    history.back();
    await waitFor(() => expect(dessus).toHaveBeenCalledTimes(1));
    expect(dessous).not.toHaveBeenCalled();
    rerender(<App depth={1} onBack={onBack} feuilles={[dessous]} />);
    await attendre(2);

    history.back();
    await waitFor(() => expect(dessous).toHaveBeenCalledTimes(1));
    rerender(<App depth={1} onBack={onBack} />);
    await attendre(1);

    history.back();
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
  });

  it('un départ refusé garde son entrée : le retour suivant est encore pour l’app', async () => {
    const onBack = vi.fn(); // ne change pas d'écran, comme avec une saisie à confirmer
    render(<App depth={1} onBack={onBack} />);
    await attendre(1);
    history.back();
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
    await attendre(1);
    history.back();
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(2));
  });

  it('fermer depuis l’interface retire l’entrée sans déclencher de retour', async () => {
    const onBack = vi.fn();
    const fermer = vi.fn();
    const { rerender } = render(<App depth={1} onBack={onBack} feuilles={[fermer]} />);
    await attendre(2);
    rerender(<App depth={0} onBack={onBack} />);
    await attendre(0);
    expect(onBack).not.toHaveBeenCalled();
    expect(fermer).not.toHaveBeenCalled();
  });
});
