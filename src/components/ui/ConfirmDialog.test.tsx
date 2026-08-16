// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import { ConfirmDialog } from './ConfirmDialog.tsx';

/**
 * Confirmation d'action irréversible — remplace `window.confirm` partout dans
 * l'app pour les suppressions/imports/archivages. L'accessibilité EST la
 * fonctionnalité ici (focus posé sur l'option sûre, piège de focus, Échap,
 * focus rendu à la fermeture) : une régression y est invisible à l'œil mais
 * casse le clavier/lecteur d'écran pour toute action destructive du projet.
 */

function afficher(over: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  return render(
    <ConfirmDialog
      title="Supprimer ?"
      message="Cette action est irréversible."
      confirmLabel="Supprimer"
      onConfirm={vi.fn()}
      onCancel={vi.fn()}
      {...over}
    />,
  );
}

afterEach(cleanup);

describe('ConfirmDialog — contenu et actions', () => {
  it('affiche titre, message et un bouton Annuler par défaut', () => {
    afficher();
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByText('Supprimer ?')).toBeTruthy();
    expect(screen.getByText('Cette action est irréversible.')).toBeTruthy();
    expect(screen.getByText('Annuler')).toBeTruthy();
  });

  it('confirmer et annuler appellent bien les callbacks respectifs', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    afficher({ onConfirm, onCancel });

    await act(async () => {
      screen.getByText('Supprimer').click();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    await act(async () => {
      screen.getByText('Annuler').click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('cliquer hors du dialogue annule ; cliquer dedans ne fait rien', async () => {
    const onCancel = vi.fn();
    afficher({ onCancel });
    const fond = screen.getByRole('alertdialog').parentElement!;

    await act(async () => {
      screen.getByRole('alertdialog').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onCancel).not.toHaveBeenCalled();

    await act(async () => {
      fond.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('ConfirmDialog — clavier et focus', () => {
  it('pose le focus sur Annuler à l’ouverture (l’option sûre, pas Entrée réflexe)', () => {
    afficher();
    expect(document.activeElement).toBe(screen.getByText('Annuler'));
  });

  it('Échap annule', async () => {
    const onCancel = vi.fn();
    afficher({ onCancel });

    await act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('piège le Tab : depuis le dernier bouton (Supprimer), Tab revient au premier (Annuler)', async () => {
    // jsdom ne simule pas le déplacement natif du focus par Tab — seuls les DEUX
    // rebouclages gérés explicitement par le composant sont testables ici : ceci
    // (dernier -> premier) et Shift+Tab (premier -> dernier, test suivant).
    afficher();
    const annuler = screen.getByText('Annuler');
    const supprimer = screen.getByText('Supprimer');

    act(() => supprimer.focus());
    expect(document.activeElement).toBe(supprimer);

    await act(async () => {
      supprimer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(document.activeElement).toBe(annuler);
  });

  it('piège le Shift+Tab : Annuler -> Shift+Tab -> Supprimer', async () => {
    afficher();
    const annuler = screen.getByText('Annuler');
    const supprimer = screen.getByText('Supprimer');

    await act(async () => {
      annuler.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(supprimer);
  });

  it('rend le focus à l’élément d’origine à la fermeture', () => {
    const ouvreur = document.createElement('button');
    ouvreur.textContent = 'Ouvrir';
    document.body.appendChild(ouvreur);
    ouvreur.focus();
    expect(document.activeElement).toBe(ouvreur);

    const { unmount } = afficher();
    expect(document.activeElement).not.toBe(ouvreur); // le dialogue a pris le focus

    unmount();
    expect(document.activeElement).toBe(ouvreur);

    ouvreur.remove();
  });
});
