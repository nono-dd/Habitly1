// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { prepareWhenIdle, preparedScreen } from './preparedScreen.ts';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const Hello = ({ name }: { name: string }) => <p>Bonjour {name}</p>;
const afficher = (Screen: React.ComponentType<{ name: string }>) =>
  render(<Suspense fallback="attente"><Screen name="Ada" /></Suspense>);

describe('preparedScreen', () => {
  it('préparé, s’affiche du premier coup', async () => {
    const Screen = preparedScreen(async () => Hello);
    await Screen.prepare();
    afficher(Screen);
    expect(screen.getByText('Bonjour Ada')).toBeTruthy();
  });

  it('demandé trop tôt, passe par l’attente puis arrive', async () => {
    const Screen = preparedScreen(async () => Hello);
    await act(async () => void afficher(Screen));
    expect(await screen.findByText('Bonjour Ada')).toBeTruthy();
  });
});

describe('prepareWhenIdle', () => {
  it('prépare un écran à la fois, dans l’ordre, puis prévient', async () => {
    vi.useFakeTimers();
    const vus: string[] = [];
    const écran = (nom: string) => ({ prepare: async () => void vus.push(nom) });
    const prêt = vi.fn();
    prepareWhenIdle([écran('a'), écran('b')], prêt);
    await vi.advanceTimersByTimeAsync(200);
    expect(vus).toEqual(['a']);
    expect(prêt).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(vus).toEqual(['a', 'b']);
    expect(prêt).toHaveBeenCalledOnce();
  });

  it('hors ligne, n’annonce pas des écrans qui manquent', async () => {
    vi.useFakeTimers();
    const prêt = vi.fn();
    prepareWhenIdle([{ prepare: async () => Promise.reject(new Error('réseau')) }], prêt);
    await vi.advanceTimersByTimeAsync(500);
    expect(prêt).not.toHaveBeenCalled();
  });
});
