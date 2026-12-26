// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { showNotice, dismissNotice } from './useNotice.ts';
import { rememberUndo, undoLast } from './useUndo.ts';
import { useShortcuts } from './useShortcuts.ts';

const onCreate = vi.fn();
const onTab = vi.fn();
function Page({ enabled = true, modal = false }: { enabled?: boolean; modal?: boolean }) {
  useShortcuts(enabled, { onCreate, onTab });
  return (
    <>
      <input aria-label="champ" />
      {modal && <div role="alertdialog" />}
    </>
  );
}
const press = (init: KeyboardEventInit, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));

beforeEach(() => {
  onCreate.mockClear();
  onTab.mockClear();
  undoLast();
});
afterEach(cleanup);

describe('raccourcis', () => {
  it('N crée, les chiffres changent d’onglet même sur un clavier français', () => {
    render(<Page />);
    press({ key: 'n', code: 'KeyN' });
    press({ key: 'é', code: 'Digit2' });
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onTab).toHaveBeenCalledWith(1);
  });

  it('se taisent dans un champ, sous une question, avec Ctrl, ou une fois coupés', () => {
    const { container, rerender } = render(<Page />);
    press({ key: 'n' }, container.querySelector('input')!);
    press({ key: 'n', ctrlKey: true });
    rerender(<Page modal />);
    press({ key: 'n' });
    rerender(<Page enabled={false} />);
    press({ key: 'n' });
    expect(onCreate).not.toHaveBeenCalled();
  });

  it('Ctrl+Z défait la dernière action, une seule fois', () => {
    render(<Page />);
    const first = vi.fn();
    const second = vi.fn();
    rememberUndo(first);
    showNotice({ message: 'Archivée', action: { label: 'Annuler', run: second } });
    press({ key: 'z', ctrlKey: true });
    press({ key: 'z', ctrlKey: true });
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

  it('un message fermé ne se défait plus', () => {
    render(<Page />);
    const run = vi.fn();
    showNotice({ message: 'Archivée', action: { label: 'Annuler', run } });
    dismissNotice();
    press({ key: 'z', ctrlKey: true });
    expect(run).not.toHaveBeenCalled();
  });
});
