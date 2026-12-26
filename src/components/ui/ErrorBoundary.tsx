import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  /**
   * `page` (défaut) : écran plein, dernier recours, seule issue = recharger.
   * `ecran` : encart dans la zone de contenu, la navigation reste utilisable —
   * l'utilisateur quitte l'écran fautif au lieu de perdre toute l'application.
   */
  variant?: 'page' | 'ecran';
  /** Nouvel essai dès que cette valeur change : un écran gardé en mémoire ne reste pas en panne. */
  resetKey?: unknown;
}

interface ErrorBoundaryState {
  error: Error | null;
}

/**
 * Dernier filet de sécurité : sans lui, toute exception de rendu (ou un chunk
 * lazy devenu introuvable après une mise à jour de la PWA — `autoUpdate` purge
 * les anciens fichiers) laisse un écran blanc définitif. Recharger suffit dans
 * les deux cas : les données vivent dans IndexedDB, rien n'est perdu.
 *
 * Composant classe : React n'expose pas `componentDidCatch` sous forme de hook.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error): void {
    console.error('Erreur non rattrapée dans l’UI :', error);
  }

  override componentDidUpdate(previous: ErrorBoundaryProps): void {
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;

    if (this.props.variant === 'ecran') {
      return (
        <div className="px-5 py-16 text-center">
          <span className="text-3xl">😵</span>
          <h2 className="mt-3 text-lg font-semibold text-ink">
            Cet écran n’a pas pu s’afficher
          </h2>
          <p className="mx-auto mt-2 max-w-[340px] text-sm leading-relaxed text-muted">
            Tes données sont intactes. Passe à un autre onglet, ou recharge si le problème
            revient.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 rounded-chip border border-line px-5 py-2.5 text-sm font-medium text-ink hover:bg-surface"
          >
            Recharger
          </button>
        </div>
      );
    }

    return (
      <div className="flex min-h-full w-full items-center justify-center bg-frame p-5">
        <div className="flex w-full max-w-[420px] flex-col items-center gap-4 rounded-sheet bg-surface px-6 py-12 text-center sm:px-8">
          <span className="text-3xl">😵</span>
          <h1 className="text-xl font-semibold text-ink">
            Quelque chose s’est mal passé
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Tes données sont en sécurité sur cet appareil. Recharger l’application
            devrait suffire à repartir.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-2 rounded-chip bg-ink px-6 py-2.5 text-sm font-semibold text-frame"
          >
            Recharger l’application
          </button>
        </div>
      </div>
    );
  }
}
