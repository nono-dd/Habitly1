// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { Sheet } from './Sheet.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

afterEach(cleanup);

describe('Sheet : isolation et focus', () => {
  it('rend le fond et le premier dialogue inertes, puis les rétablit dans l’ordre', async () => {
    function Demo() {
      const [outer, setOuter] = useState(false);
      const [inner, setInner] = useState(false);
      return <>
        <button onClick={() => setOuter(true)}>Ouvrir</button>
        {outer && <Sheet labelledBy="outer-title" onClose={() => setOuter(false)}>
          <h2 id="outer-title">Éditeur</h2>
          <button onClick={() => setInner(true)}>Question</button>
          <button onClick={() => setOuter(false)}>Fermer</button>
        </Sheet>}
        {inner && <ConfirmDialog title="Confirmer ?" message="Vérifie." confirmLabel="Confirmer" onConfirm={() => setInner(false)} onCancel={() => setInner(false)} />}
      </>;
    }
    const { container } = render(<Demo />);
    const open = screen.getByText('Ouvrir');
    open.focus();
    await act(async () => open.click());
    expect(container.hasAttribute('inert')).toBe(true);
    const outer = document.querySelector('[role="dialog"]')!.parentElement!;
    const question = screen.getByText('Question');
    question.focus();
    await act(async () => question.click());
    expect(outer.hasAttribute('inert')).toBe(true);
    expect(container.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(screen.getByText('Annuler'));
    await act(async () => screen.getByText('Annuler').click());
    expect(outer.hasAttribute('inert')).toBe(false);
    expect(container.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(question);
    await act(async () => screen.getByText('Fermer').click());
    expect(container.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(open);
  });

  it('ignore les contrôles masqués et désactivés aux extrémités de la tabulation', async () => {
    render(<Sheet labelledBy="title" onClose={vi.fn()}>
      <h2 id="title">Exemple</h2>
      <button>Premier</button>
      <button disabled>Indisponible</button>
      <button style={{ display: 'none' }}>Masqué</button>
      <details><summary>Note</summary><textarea aria-label="Note masquée" /></details>
    </Sheet>);
    const summary = screen.getByText('Note');
    summary.focus();
    await act(async () => summary.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
    expect(document.activeElement).toBe(screen.getByText('Premier'));
  });
});
