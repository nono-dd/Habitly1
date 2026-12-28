// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { act } from 'react';
import type { ReactNode } from 'react';

/**
 * Porte d'entrée de la section privée — création/déverrouillage du coffre.
 * `VaultProvider` et ses hooks sont remplacés (le chiffrement a ses propres
 * tests, cf. lib/vaultCrypto.test.ts) : ce qui compte ici est le câblage —
 * quel formulaire s'affiche selon l'état du coffre, et qu'aucune écriture ne
 * parte sans passer par la validation attendue.
 */

const etat = vi.hoisted(() => ({
  hasVault: undefined as boolean | undefined,
  unlocked: false,
}));
const ecrire = vi.hoisted(() => ({
  setup: vi.fn(async () => {}),
  unlock: vi.fn(async () => true),
  importPrivateBackup: vi.fn(async () => ({
    habits: 1,
    habitLogs: 5,
    journalEntries: 0,
  })),
}));

vi.mock('../../hooks/useVault.tsx', () => ({
  VaultProvider: ({ children }: { children: ReactNode }) => children,
  useHasVault: () => etat.hasVault,
  useVault: () => ({
    unlocked: etat.unlocked,
    key: null,
    setup: ecrire.setup,
    unlock: ecrire.unlock,
    lock: vi.fn(),
  }),
}));
vi.mock('../../hooks/usePrivateBackup.ts', () => ({ importPrivateBackup: ecrire.importPrivateBackup }));

import { PrivateGate } from './PrivateGate.tsx';

function setInput(el: HTMLElement, value: string) {
  const input = el as HTMLInputElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  etat.hasVault = undefined;
  etat.unlocked = false;
  ecrire.setup.mockClear();
  ecrire.unlock.mockClear().mockResolvedValue(true);
  ecrire.importPrivateBackup.mockClear();
});
afterEach(cleanup);

describe('PrivateGate — chargement et déverrouillé', () => {
  it('affiche un état de chargement tant que l’existence du coffre est inconnue', () => {
    etat.hasVault = undefined;
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);
    expect(screen.getByText('Chargement…')).toBeTruthy();
    expect(screen.queryByText('Contenu privé')).toBeNull();
  });

  it('affiche directement les enfants une fois déverrouillé, sans passer par un formulaire', () => {
    etat.hasVault = true;
    etat.unlocked = true;
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);
    expect(screen.getByText('Contenu privé')).toBeTruthy();
    expect(screen.queryByText('Mot de passe')).toBeNull();
  });
});

describe('PrivateGate — création du coffre (aucun coffre existant)', () => {
  beforeEach(() => {
    etat.hasVault = false;
  });

  it('refuse moins de 4 caractères ; la règle est écrite avant qu’on se trompe', async () => {
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);
    setInput(screen.getByLabelText('Mot de passe (4 caractères au moins)'), 'abc');
    setInput(screen.getByLabelText('Confirmer le mot de passe'), 'abc');
    await act(async () => screen.getByText('Créer').click());
    expect(screen.getByRole('alert').id).toBe('coffre-mdp-erreur');
    expect(ecrire.setup).not.toHaveBeenCalled();
  });

  it('signale une confirmation qui ne correspond pas, sans appeler setup', async () => {
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);
    setInput(screen.getByLabelText(/^Mot de passe/), 'abcd1234');
    setInput(screen.getByLabelText('Confirmer le mot de passe'), 'autrechose');

    await act(async () => {
      screen.getByText('Créer').click();
    });
    expect(screen.getByRole('alert').textContent).toBe('Les mots de passe ne correspondent pas.');
    expect(document.activeElement).toBe(screen.getByLabelText('Confirmer le mot de passe'));
    expect(ecrire.setup).not.toHaveBeenCalled();
  });

  it('crée le coffre une fois les deux mots de passe alignés', async () => {
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);
    setInput(screen.getByLabelText(/^Mot de passe/), 'abcd1234');
    setInput(screen.getByLabelText('Confirmer le mot de passe'), 'abcd1234');

    await act(async () => {
      screen.getByText('Créer').click();
    });
    expect(ecrire.setup).toHaveBeenCalledWith('abcd1234');
  });
});

describe('PrivateGate — déverrouillage (coffre existant)', () => {
  beforeEach(() => {
    etat.hasVault = true;
  });

  it('sans saisie, dit quoi écrire et n’essaie rien', async () => {
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);
    await act(async () => screen.getByText('Déverrouiller').click());
    expect(screen.getByRole('alert').textContent).toBe('Écris ton mot de passe.');
    expect(ecrire.unlock).not.toHaveBeenCalled();
  });

  it('affiche une erreur sur mot de passe incorrect, sans vider le champ', async () => {
    ecrire.unlock.mockResolvedValue(false);
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);
    const input = screen.getByLabelText('Mot de passe') as HTMLInputElement;
    setInput(input, 'faux-mdp');

    await act(async () => {
      screen.getByText('Déverrouiller').click();
    });

    expect(ecrire.unlock).toHaveBeenCalledWith('faux-mdp');
    expect(screen.getByText('Mot de passe incorrect.')).toBeTruthy();
    expect(input.value).toBe('faux-mdp'); // la saisie n'est pas perdue après un échec
    setInput(input, 'faux-mdpp');
    expect(screen.queryByRole('alert')).toBeNull(); // on corrige : le reproche s'en va
  });

  it('Entrée dans le champ déclenche la même validation que le bouton', async () => {
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);
    const input = screen.getByLabelText('Mot de passe') as HTMLInputElement;
    setInput(input, 'bon-mdp');

    await act(async () => {
      fireEvent.submit(input.form!); // ce que fait Entrée dans un formulaire
    });

    expect(ecrire.unlock).toHaveBeenCalledWith('bon-mdp');
  });
});

describe('PrivateGate — import de sauvegarde', () => {
  it('demande confirmation avant d’écraser le coffre ; annuler n’importe rien', async () => {
    etat.hasVault = false;
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);

    const file = new File(['{}'], 'prive.json', { type: 'application/json' });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(screen.getByRole('alertdialog')).toBeTruthy();
    await act(async () => {
      screen.getByText('Annuler').click();
    });
    expect(ecrire.importPrivateBackup).not.toHaveBeenCalled();
  });

  it('une fois confirmé, importe le fichier choisi', async () => {
    etat.hasVault = false;
    render(<PrivateGate onBack={vi.fn()}>Contenu privé</PrivateGate>);

    const file = new File(['{}'], 'prive.json', { type: 'application/json' });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    await act(async () => {
      setInput(screen.getByLabelText('Mot de passe de la sauvegarde') as HTMLInputElement, 'mot-de-passe');
    });
    await act(async () => {
      screen.getByText('Remplacer').click();
    });
    expect(ecrire.importPrivateBackup).toHaveBeenCalledWith(file, 'mot-de-passe');
  });
});
