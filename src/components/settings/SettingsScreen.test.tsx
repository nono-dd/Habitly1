// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Profile } from '../../lib/profile.ts';

/**
 * Écran Réglages — seule protection contre une perte de données (pas de
 * backend, cf. CLAUDE.md) : export/import et validation du profil doivent
 * rester fiables. Les hooks de persistance sont remplacés (chacun a ses
 * propres tests), la logique de validation (`lib/validation`) est réelle.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026

const ecrire = vi.hoisted(() => ({
  saveProfile: vi.fn(),
  exportBackup: vi.fn(async () => {}),
  importBackup: vi.fn(async () => ({
    habits: 2,
    habitLogs: 30,
    earnedBadges: 1,
    goals: 0,
    milestones: 0,
    measurements: 0,
    goalReviews: 0,
    challenges: 0,
    profile: null as Profile | null,
  })),
}));

vi.mock('../../hooks/useProfile.ts', () => ({
  useProfile: () => [null, ecrire.saveProfile],
}));
vi.mock('../../hooks/useBackup.ts', () => ({
  exportBackup: ecrire.exportBackup,
  importBackup: ecrire.importBackup,
  getLastBackupAt: () => null,
}));
vi.mock('../../hooks/useStorageHealth.ts', () => ({ useStoragePersisted: () => true }));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { SettingsScreen } from './SettingsScreen.tsx';

function afficher() {
  return render(<SettingsScreen onBack={vi.fn()} onImported={vi.fn()} onOpenPrivate={vi.fn()} />);
}

function setInput(el: HTMLElement, value: string) {
  const input = el as HTMLInputElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  ecrire.saveProfile.mockClear();
  ecrire.exportBackup.mockClear();
  ecrire.importBackup.mockClear();
});
afterEach(cleanup);

describe('SettingsScreen — profil', () => {
  it('un prénom avec des chiffres n’est pas enregistré, l’erreur s’affiche', async () => {
    afficher();
    setInput(screen.getByLabelText('Prénom'), 'Al3x');

    expect(ecrire.saveProfile).not.toHaveBeenCalled();
    expect(
      screen.getByText('Prénom requis, lettres uniquement : une saisie invalide n\'est pas enregistrée.'),
    ).toBeTruthy();
  });

  it.each([
    ['dans le futur', '2099-01-01'],
    ['qui donnerait plus de 120 ans', '1901-01-01'],
  ])('une date de naissance %s n’est pas enregistrée', (_, date) => {
    afficher();
    setInput(screen.getByLabelText('Prénom'), 'Alex');
    ecrire.saveProfile.mockClear();
    setInput(screen.getByLabelText('Date de naissance (facultative)'), date);

    expect(ecrire.saveProfile).not.toHaveBeenCalled();
    expect(screen.getByText(/120 ans maximum/)).toBeTruthy();
  });

  it('enregistre le profil nettoyé ; le nom est facultatif', async () => {
    afficher();
    setInput(screen.getByLabelText('Prénom'), '  Alex  ');
    expect(ecrire.saveProfile).toHaveBeenLastCalledWith({ firstName: 'Alex', lastName: '' });

    setInput(screen.getByLabelText('Nom'), 'Durand');
    expect(ecrire.saveProfile).toHaveBeenLastCalledWith({ firstName: 'Alex', lastName: 'Durand' });
  });
});

describe('SettingsScreen — export', () => {
  it('le bouton Exporter appelle exportBackup avec le profil courant', async () => {
    afficher();
    await act(async () => {
      screen.getByText('Exporter').click();
    });
    expect(ecrire.exportBackup).toHaveBeenCalledTimes(1);
    // `useProfile` est mocké à `[null, ...]` dans ce fichier (cf. tête de
    // fichier) : c'est bien cette valeur, et non un profil implicite, qui doit
    // être transmise à `exportBackup`.
    expect(ecrire.exportBackup).toHaveBeenCalledWith(null);
  });
});

describe('SettingsScreen — import', () => {
  it('demande confirmation puis restaure via importBackup', async () => {
    const onImported = vi.fn();
    render(<SettingsScreen onBack={vi.fn()} onImported={onImported} onOpenPrivate={vi.fn()} />);

    const file = new File(['{}'], 'sauvegarde.json', { type: 'application/json' });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(ecrire.importBackup).not.toHaveBeenCalled();

    await act(async () => {
      screen.getByText('Remplacer').click();
    });

    expect(ecrire.importBackup).toHaveBeenCalledWith(file);
    expect(onImported).toHaveBeenCalledTimes(1);
    // Mock par défaut : `profile: null` (cf. tête de fichier) — le cas d'un
    // fichier v1/v2/v3, ou d'un profil trop malformé pour être restauré.
    expect(onImported).toHaveBeenCalledWith(null);
    expect(screen.getByText(/2 habitude\(s\), 30 check-in\(s\)/)).toBeTruthy();
  });

  it('un profil présent dans le fichier importé remonte à onImported, pas à saveProfile', async () => {
    // Cet écran est démonté juste après un import réussi (l'appelant change
    // d'écran) : persister le profil ICI mettrait à jour un état sur le point
    // de disparaître. C'est à `onImported` de le porter jusqu'à l'appelant,
    // qui a sa propre instance de `useProfile()` (cf. App.tsx).
    const profil = { firstName: 'Alex', lastName: 'Durand' };
    ecrire.importBackup.mockResolvedValueOnce({
      habits: 0, habitLogs: 0, earnedBadges: 0, goals: 0,
      milestones: 0, measurements: 0, goalReviews: 0, challenges: 0,
      profile: profil,
    });
    const onImported = vi.fn();
    render(<SettingsScreen onBack={vi.fn()} onImported={onImported} onOpenPrivate={vi.fn()} />);

    const file = new File(['{}'], 'sauvegarde.json', { type: 'application/json' });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      screen.getByText('Remplacer').click();
    });

    expect(onImported).toHaveBeenCalledWith(profil);
    expect(ecrire.saveProfile).not.toHaveBeenCalled();
  });
});
