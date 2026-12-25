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
vi.mock('../../hooks/useProfile.ts', () => ({ legacyUserName: () => '' }));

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
  it('le bouton reste désactivé tant que le prénom est invalide', () => {
    render(<OnboardingScreen onDone={vi.fn()} />);
    const submit = screen.getByText('C\'est parti');
    expect(submit).toHaveProperty('disabled', true);

    setInput(screen.getByPlaceholderText('ex. Alex'), 'Al3x'); // chiffre interdit
    expect(submit).toHaveProperty('disabled', true);
    expect(screen.getByText('Lettres uniquement (tirets et apostrophes acceptés).')).toBeTruthy();
  });

  it('le prénom suffit pour commencer', async () => {
    const onDone = vi.fn();
    render(<OnboardingScreen onDone={onDone} />);

    setInput(screen.getByPlaceholderText('ex. Alex'), '  Alex  ');

    const submit = screen.getByText('C\'est parti');
    expect(submit).toHaveProperty('disabled', false);

    await act(async () => {
      submit.click();
    });

    expect(onDone).toHaveBeenCalledTimes(1);
    const profile = onDone.mock.calls[0]![0] as Profile;
    expect(profile).toEqual({ firstName: 'Alex', lastName: '' });
  });

});
