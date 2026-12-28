// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Profile } from '../../lib/profile.ts';

/**
 * Écran Réglages — seule protection contre une perte de données (pas de
 * backend, cf. CLAUDE.md) : export/import doivent
 * rester fiables. Les hooks de persistance sont remplacés (chacun a ses
 * propres tests), la logique de validation (`lib/validation`) est réelle.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026

const ecrire = vi.hoisted(() => ({
  exportBackup: vi.fn(async () => {}),
  previewBackup: vi.fn(async () => ({
    exportedAt: '2026-08-03T09:00:00.000Z',
    incoming: { habits: 2, habitLogs: 30, goals: 0 },
    current: { habits: 5, habitLogs: 320, goals: 1 },
  })),
  restoreSnapshot: vi.fn(async () => ({
    habits: 1, habitLogs: 2, earnedBadges: 0, goals: 0, milestones: 0, measurements: 0, goalReviews: 0,
    challenges: 0, profile: null as Profile | null,
  })),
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

const demander = vi.hoisted(() => vi.fn(async () => false));
vi.mock('../../hooks/useReminders.ts', () => ({ requestReminderPermission: demander }));
vi.mock('../../hooks/useBackup.ts', () => ({
  exportBackup: ecrire.exportBackup,
  importBackup: ecrire.importBackup,
  previewBackup: ecrire.previewBackup,
  getLastBackupAt: () => null,
  restoreSnapshot: ecrire.restoreSnapshot,
}));
const copies = vi.hoisted(() => ({ liste: [] as unknown[] }));
vi.mock('../../hooks/useSnapshots.ts', () => ({ useSnapshots: () => copies.liste }));
vi.mock('../../hooks/useStorageHealth.ts', () => ({ useStoragePersisted: () => true }));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { soundsOn } from '../../hooks/useStoredFlag.ts';
import { SettingsScreen } from './SettingsScreen.tsx';

function afficher() {
  return render(<SettingsScreen profile={null} onOpenProfile={vi.fn()} onBack={vi.fn()} onImported={vi.fn()} onOpenPrivate={vi.fn()} />);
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
  ecrire.exportBackup.mockClear();
  ecrire.importBackup.mockClear();
});
afterEach(cleanup);

describe('SettingsScreen — rappel et sons', () => {
  it('notifications refusées : le rappel reste coupé et dit pourquoi', async () => {
    afficher();
    await act(async () => screen.getByRole('switch', { name: /Rappel quotidien/ }).click());
    expect(screen.getByRole('switch', { name: /Rappel quotidien/ })).toHaveProperty('checked', false);
    expect(screen.getByText('Les notifications sont bloquées.')).toBeTruthy();
  });

  it('acceptées : il s’active à 21:30, et l’heure se change', async () => {
    demander.mockResolvedValueOnce(true);
    afficher();
    await act(async () => screen.getByRole('switch', { name: /Rappel quotidien/ }).click());
    expect(screen.getByText('Tous les jours à 21:30')).toBeTruthy();
    setInput(screen.getByLabelText(/^Heure du rappel/), '08:15');
    expect(JSON.parse(localStorage.getItem('habit-tracker:dailyReminder')!)).toEqual({ on: true, time: '08:15' });
    await act(async () => screen.getByRole('switch', { name: /Rappel quotidien/ }).click());
    localStorage.removeItem('habit-tracker:dailyReminder');
  });

  it('coupe les sons', () => {
    afficher();
    act(() => screen.getByRole('switch', { name: 'Sons de l’application' }).click());
    expect(soundsOn()).toBe(false);
    act(() => screen.getByRole('switch', { name: 'Sons de l’application' }).click());
    expect(soundsOn()).toBe(true);
  });
});

describe('SettingsScreen — export', () => {
  it('le bouton Exporter appelle exportBackup avec le profil courant', async () => {
    afficher();
    await act(async () => {
      screen.getByText('Exporter').click();
    });
    expect(ecrire.exportBackup).toHaveBeenCalledTimes(1);
    expect(ecrire.exportBackup).toHaveBeenCalledWith(null);
  });
});

describe('SettingsScreen — copies et accueil', () => {
  it('revient à une copie, après confirmation', async () => {
    copies.liste = [{ id: '2026-08-11', kind: 'daily', createdAt: '2026-08-11T08:00:00', habits: 1, habitLogs: 2, goals: 0 }];
    const onImported = vi.fn();
    render(<SettingsScreen profile={null} onOpenProfile={vi.fn()} onBack={vi.fn()} onImported={onImported} onOpenPrivate={vi.fn()} />);
    act(() => screen.getByRole('button', { name: 'Revenir à la copie de mardi 11 août à 08:00' }).click());
    expect(screen.getByRole('alertdialog').textContent).toContain('1 habitude, 2 check-ins');
    expect(ecrire.restoreSnapshot).not.toHaveBeenCalled();
    await act(async () => screen.getByRole('button', { name: 'Revenir' }).click());
    expect(ecrire.restoreSnapshot).toHaveBeenCalledWith('2026-08-11', null);
    expect(onImported.mock.calls[0]![1]).toMatch(/^Copie remise en place : 1 habitude/);
    copies.liste = [];
  });

  it('retient la place des habitudes faites', () => {
    afficher();
    expect(screen.getByRole('button', { name: 'En bas' })).toHaveProperty('ariaPressed', 'true');
    act(() => screen.getByRole('button', { name: 'En place' }).click());
    expect(localStorage.getItem('habit-tracker:donePlace')).toBe('inPlace');
    act(() => screen.getByRole('button', { name: 'En bas' }).click());
  });
});

describe('SettingsScreen — import', () => {
  it('demande confirmation puis restaure via importBackup', async () => {
    const onImported = vi.fn();
    render(<SettingsScreen profile={null} onOpenProfile={vi.fn()} onBack={vi.fn()} onImported={onImported} onOpenPrivate={vi.fn()} />);

    const file = new File(['{}'], 'sauvegarde.json', { type: 'application/json' });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const question = screen.getByRole('alertdialog').textContent;
    expect(question).toContain('« sauvegarde.json », du 3 août 2026, contient 2 habitudes, 30 check-ins et 0 objectif.');
    expect(question).toContain('5 habitudes, 320 check-ins et 1 objectif');
    expect(question).toContain('Une copie de tes données actuelles sera gardée');
    expect(ecrire.importBackup).not.toHaveBeenCalled();

    await act(async () => {
      screen.getByText('Remplacer').click();
    });

    expect(ecrire.importBackup).toHaveBeenCalledWith(file, null);
    expect(onImported).toHaveBeenCalledTimes(1);
    // Mock par défaut : `profile: null` (cf. tête de fichier) — le cas d'un
    // fichier v1/v2/v3, ou d'un profil trop malformé pour être restauré.
    // Le résumé remonte aussi : cet écran disparaît avant qu'on ait pu le lire.
    expect(onImported).toHaveBeenCalledWith(
      null,
      'Sauvegarde restaurée : 2 habitudes, 30 check-ins, 1 badge, 0 objectif.',
    );
  });

  it('un fichier illisible se dit tout de suite, sans demander de remplacer quoi que ce soit', async () => {
    ecrire.previewBackup.mockRejectedValueOnce(new Error('Fichier JSON invalide.'));
    afficher();
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      Object.defineProperty(fileInput, 'files', { value: [new File(['x'], 'photo.json')], configurable: true });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(screen.getByText('Fichier JSON invalide.')).toBeTruthy();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('un profil présent dans le fichier importé remonte à onImported', async () => {
    // Cet écran est démonté juste après un import réussi (l'appelant change
    // d'écran) : c'est à `onImported` de porter le profil jusqu'à lui (cf. App.tsx).
    const profil = { firstName: 'Alex', lastName: 'Durand' };
    ecrire.importBackup.mockResolvedValueOnce({
      habits: 0, habitLogs: 0, earnedBadges: 0, goals: 0,
      milestones: 0, measurements: 0, goalReviews: 0, challenges: 0,
      profile: profil,
    });
    const onImported = vi.fn();
    render(<SettingsScreen profile={null} onOpenProfile={vi.fn()} onBack={vi.fn()} onImported={onImported} onOpenPrivate={vi.fn()} />);

    const file = new File(['{}'], 'sauvegarde.json', { type: 'application/json' });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      Object.defineProperty(fileInput, 'files', { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      screen.getByText('Remplacer').click();
    });

    expect(onImported).toHaveBeenCalledWith(profil, expect.any(String));
  });
});
