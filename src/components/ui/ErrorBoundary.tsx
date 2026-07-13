import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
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

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex min-h-full w-full items-center justify-center bg-[radial-gradient(120%_80%_at_50%_-10%,#15171F_0%,#0B0D11_60%)] p-5">
        <div className="flex w-[420px] max-w-full flex-col items-center gap-4 rounded-[34px] border border-line-soft bg-frame px-8 py-12 text-center">
          <span className="text-3xl">😵</span>
          <h1 className="font-display text-xl font-semibold text-ink">
            Quelque chose s’est mal passé
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            Tes données sont en sécurité sur cet appareil. Recharger l’application
            devrait suffire à repartir.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-2 rounded-xl bg-accent px-6 py-2.5 text-sm font-semibold text-frame"
          >
            Recharger l’application
          </button>
        </div>
      </div>
    );
  }
}
