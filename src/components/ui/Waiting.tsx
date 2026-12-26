/**
 * Attente d'un écran ou de ses données. Rien ne se voit pendant la première seconde
 * (cf. `--animate-wait`) : un mot qui clignote ralentit plus qu'il n'informe.
 */
export function Waiting({ className = 'py-10' }: { className?: string }) {
  return (
    <p role="status" className={`animate-wait text-center text-base text-muted ${className}`}>
      Chargement…
    </p>
  );
}
