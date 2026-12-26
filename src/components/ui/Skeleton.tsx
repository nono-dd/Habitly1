/**
 * Bloc pulsé qui tient la place d'un contenu en cours de chargement.
 *
 * Les dimensions viennent de l'appelant : un squelette n'a d'intérêt que s'il a
 * la forme de ce qu'il remplace — sinon l'arrivée des données provoque un saut
 * de mise en page, exactement ce qu'on cherchait à éviter.
 */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span className={`block animate-pulse rounded-cell bg-line ${className}`} />;
}
