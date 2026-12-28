// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { HabitDraft } from '../../hooks/useHabits.ts';
import type { Profile } from '../../lib/profile.ts';

/**
 * Écran de bienvenue — premier lancement, seul endroit qui crée le profil.
 * `legacyUserName` touche `localStorage` au montage (préremplissage prénom
 * hérité) : mocké pour ne pas dépendre de l'état du storage entre tests.
 */
vi.mock('../../hooks/useHabits.ts', () => ({ useAllHabits: () => [] }));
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
  const cliquer = (nom: string) => act(async () => screen.getByRole('button', { name: nom }).click());

  it('dit ce qui manque au clic, sans jamais griser le bouton', async () => {
    const onDone = vi.fn();
    render(<OnboardingScreen onDone={onDone} />);
    await cliquer('Continuer');
    expect(screen.getByRole('alert').textContent).toBe('Écris ton prénom, ou appuie sur « Passer ».');
    expect(document.activeElement).toBe(screen.getByLabelText(/^Ton prénom/));

    setInput(screen.getByLabelText(/^Ton prénom/), 'Al3x'); // chiffre interdit
    expect(screen.getByRole('alert').textContent).toMatch(/^Écris seulement des lettres/);
    await cliquer('Continuer');
    expect(screen.getByText('1 sur 2')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('un prénom puis un exemple : le profil et la première habitude partent ensemble', async () => {
    const onDone = vi.fn();
    render(<OnboardingScreen onDone={onDone} />);
    setInput(screen.getByLabelText(/^Ton prénom/), '  Alex  ');
    await cliquer('Continuer');
    expect(screen.getByText('2 sur 2')).toBeTruthy();
    await cliquer('Lire');
    await cliquer('Enregistrer');

    expect(onDone).toHaveBeenCalledTimes(1);
    const [profile, habit] = onDone.mock.calls[0] as [Profile, HabitDraft];
    expect(profile).toEqual({ firstName: 'Alex', lastName: '' });
    expect(habit).toMatchObject({
      name: 'Lire',
      frequency: { type: 'DAILY' },
      tracking: { type: 'QUANTITY', unit: 'pages', target: 10 },
    });
  });

  it('les deux étapes se passent', async () => {
    const onDone = vi.fn();
    render(<OnboardingScreen onDone={onDone} />);
    await cliquer('Passer');
    await cliquer('Passer');
    expect(onDone).toHaveBeenCalledExactlyOnceWith({ firstName: '', lastName: '' });
  });
});
