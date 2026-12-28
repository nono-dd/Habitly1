// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import { ProfileScreen } from './ProfileScreen.tsx';

vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => new Date(2026, 7, 12) }));

const onSave = vi.fn();
const afficher = () => render(<ProfileScreen profile={{ firstName: '', lastName: '' }} onSave={onSave} onBack={vi.fn()} />);
const enregistrer = () => act(async () => screen.getByRole('button', { name: 'Enregistrer' }).click());

function setInput(el: HTMLElement, value: string) {
  const input = el as HTMLInputElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => onSave.mockClear());
afterEach(cleanup);

describe('ProfileScreen', () => {
  it('un prénom avec des chiffres n’est pas enregistré, l’erreur s’affiche', async () => {
    afficher();
    setInput(screen.getByLabelText(/^Prénom/), 'Al3x');
    await enregistrer();
    expect(onSave).not.toHaveBeenCalled();
    // Sous SON champ, et relié à lui.
    expect(screen.getByRole('alert').id).toBe('profil-prenom-erreur');
    expect(screen.getByLabelText(/^Prénom/).getAttribute('aria-describedby')).toBe('profil-prenom-erreur');
  });

  it.each([
    ['dans le futur', '2099-01-01'],
    ['qui donnerait plus de 120 ans', '1901-01-01'],
  ])('une date de naissance %s n’est pas enregistrée', async (_, date) => {
    afficher();
    setInput(screen.getByLabelText(/^Prénom/), 'Alex');
    setInput(screen.getByLabelText('Date de naissance (facultatif)'), date);
    await enregistrer();
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/120 ans au plus/)).toBeTruthy();
  });

  it('enregistre le profil nettoyé ; le nom est facultatif', async () => {
    afficher();
    setInput(screen.getByLabelText(/^Prénom/), '  Alex  ');
    await enregistrer();
    expect(onSave).toHaveBeenLastCalledWith({ firstName: 'Alex', lastName: '' });
    setInput(screen.getByLabelText('Nom (facultatif)'), 'Durand');
    await enregistrer();
    expect(onSave).toHaveBeenLastCalledWith({ firstName: 'Alex', lastName: 'Durand' });
  });
});
