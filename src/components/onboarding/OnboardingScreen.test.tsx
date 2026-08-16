// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Profile } from '../../lib/profile.ts';

/**
 * Écran de bienvenue — premier lancement, seul endroit qui crée le profil.
 * `legacyUserName` touche `localStorage` au montage (préremplissage prénom
 * hérité) : mocké pour ne pas dépendre de l'état du storage entre tests.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026

vi.mock('../../hooks/useProfile.ts', () => ({ legacyUserName: () => '' }));
vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));

import { OnboardingScreen } from './OnboardingScreen.tsx';

function setInput(el: HTMLElement, value: string) {
  const input = el as HTMLInputElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

afterEach(cleanup);

describe('OnboardingScreen', () => {
  it('le bouton reste désactivé tant que prénom/nom sont invalides', () => {
    render(<OnboardingScreen onDone={vi.fn()} />);
    const submit = screen.getByText('C\'est parti');
    expect(submit).toHaveProperty('disabled', true);

    setInput(screen.getByPlaceholderText('ex. Alex'), 'Al3x'); // chiffre interdit
    expect(submit).toHaveProperty('disabled', true);
    expect(screen.getByText('Lettres uniquement (tirets et apostrophes acceptés).')).toBeTruthy();
  });

  it('prénom + nom valides suffisent (date de naissance facultative)', async () => {
    const onDone = vi.fn();
    render(<OnboardingScreen onDone={onDone} />);

    setInput(screen.getByPlaceholderText('ex. Alex'), '  Alex  ');
    setInput(screen.getByPlaceholderText('ex. Durand'), 'Durand');

    const submit = screen.getByText('C\'est parti');
    expect(submit).toHaveProperty('disabled', false);

    await act(async () => {
      submit.click();
    });

    expect(onDone).toHaveBeenCalledTimes(1);
    const profile = onDone.mock.calls[0]![0] as Profile;
    expect(profile).toEqual({ firstName: 'Alex', lastName: 'Durand' });
  });

  it('une date de naissance dans le futur bloque l’envoi', () => {
    render(<OnboardingScreen onDone={vi.fn()} />);
    setInput(screen.getByPlaceholderText('ex. Alex'), 'Alex');
    setInput(screen.getByPlaceholderText('ex. Durand'), 'Durand');

    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    setInput(dateInput, '2026-08-13'); // lendemain d'AUJOURD_HUI

    expect(screen.getByText('C\'est parti')).toHaveProperty('disabled', true);
    expect(screen.getByText(/Entre le 01\/01\/1900 et aujourd’hui/)).toBeTruthy();
  });

  it('un âge invraisemblable (> 120 ans) bloque l’envoi malgré une date dans 1900→aujourd’hui', () => {
    // Une faute de frappe classique (ex. 1901 au lieu de 2001) reste dans la
    // fenêtre 1900→aujourd'hui mais donne un âge que la borne haute doit rejeter.
    render(<OnboardingScreen onDone={vi.fn()} />);
    setInput(screen.getByPlaceholderText('ex. Alex'), 'Alex');
    setInput(screen.getByPlaceholderText('ex. Durand'), 'Durand');

    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    setInput(dateInput, '1905-08-12'); // 121 ans à AUJOURD_HUI (12 août 2026)

    expect(screen.getByText('C\'est parti')).toHaveProperty('disabled', true);
    expect(screen.getByText(/120 ans maximum/)).toBeTruthy();
  });
});
