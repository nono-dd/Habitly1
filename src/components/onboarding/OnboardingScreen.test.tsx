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
  it('dit ce qui manque au clic, sans jamais griser le bouton', async () => {
    const onDone = vi.fn();
    render(<OnboardingScreen onDone={onDone} />);
    const submit = screen.getByText('C\'est parti');
    await act(async () => submit.click());
    expect(screen.getByRole('alert').textContent).toBe('Écris ton prénom pour commencer.');
    expect(document.activeElement).toBe(screen.getByLabelText('Ton prénom'));

    setInput(screen.getByLabelText('Ton prénom'), 'Al3x'); // chiffre interdit
    expect(screen.getByRole('alert').textContent).toBe('Lettres uniquement (tirets et apostrophes acceptés).');
    await act(async () => submit.click());
    expect(onDone).not.toHaveBeenCalled();
  });

  it('le prénom suffit pour commencer', async () => {
    const onDone = vi.fn();
    render(<OnboardingScreen onDone={onDone} />);

    setInput(screen.getByPlaceholderText('ex. Alex'), '  Alex  ');

    const submit = screen.getByText('C\'est parti');
    await act(async () => {
      submit.click();
    });

    expect(onDone).toHaveBeenCalledTimes(1);
    const profile = onDone.mock.calls[0]![0] as Profile;
    expect(profile).toEqual({ firstName: 'Alex', lastName: '' });
  });

});
