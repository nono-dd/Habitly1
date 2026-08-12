/**
 * Indicateur d'attente des actions secondaires (export, import…) — jamais pour
 * un check-in, qui doit répondre au doigt sans jalon d'attente
 * (cf. hooks/useOptimisticCheckins).
 *
 * Purement décoratif : c'est le libellé du bouton (et son `aria-busy`) qui porte
 * l'information pour les lecteurs d'écran.
 */
export function Spinner({ size = 15, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
    />
  );
}
