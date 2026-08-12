// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ErrorBoundary } from './ErrorBoundary.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Casse(): never {
  throw new Error('rendu impossible');
}

/** React journalise toute erreur capturée : on la fait taire pour ne pas
 *  polluer la sortie des tests. */
function silence() {
  vi.spyOn(console, 'error').mockImplementation(() => {});
}

describe('ErrorBoundary', () => {
  it('laisse passer ses enfants quand tout va bien', () => {
    render(
      <ErrorBoundary>
        <p>contenu</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('contenu')).toBeDefined();
  });

  it('variante page : propose de recharger l’application', () => {
    silence();
    render(
      <ErrorBoundary>
        <Casse />
      </ErrorBoundary>,
    );
    expect(screen.getByText(/Quelque chose s’est mal passé/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Recharger l’application' })).toBeDefined();
  });

  it('variante écran : encart local, sans prétendre que toute l’app est morte', () => {
    silence();
    render(
      <ErrorBoundary variant="ecran">
        <Casse />
      </ErrorBoundary>,
    );
    expect(screen.getByText(/Cet écran n’a pas pu s’afficher/)).toBeDefined();
    // Pas de discours « recharger l'application » : la navigation reste utilisable.
    expect(screen.queryByText(/Recharger l’application/)).toBeNull();
  });

  it('journalise la cause pour le diagnostic', () => {
    const journal = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary variant="ecran">
        <Casse />
      </ErrorBoundary>,
    );
    expect(
      journal.mock.calls.some((args) => String(args[0]).includes('Erreur non rattrapée')),
    ).toBe(true);
  });

  it('remonter la frontière (nouvelle `key`) la réarme', () => {
    silence();
    const { rerender } = render(
      <ErrorBoundary key="ecran-a" variant="ecran">
        <Casse />
      </ErrorBoundary>,
    );
    expect(screen.getByText(/Cet écran n’a pas pu s’afficher/)).toBeDefined();

    // C'est ce que fait App au changement d'écran : `key={screen}`.
    rerender(
      <ErrorBoundary key="ecran-b" variant="ecran">
        <p>écran suivant</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('écran suivant')).toBeDefined();
  });
});
