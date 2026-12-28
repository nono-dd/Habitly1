/** Mot-symbole officiel fourni par Hability, sans modifier ses proportions. */
export function Logo({ className = '', onBlue = false }: { className?: string; onBlue?: boolean }) {
  return onBlue ? (
    <img data-logo src="/brand/hability-logo-blanc.svg" alt="Hability" width={3326} height={930} className={`block h-auto shrink-0 ${className}`} />
  ) : (
    <span data-logo role="img" aria-label="Hability" className={`hability-wordmark shrink-0 ${className}`} />
  );
}
