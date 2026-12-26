/**
 * La dernière action qu'on peut défaire, pour Ctrl+Z. Une seule : au-delà, on ne sait
 * plus ce qu'on annule. Module simple, sans React : personne ne l'affiche.
 */
let last: (() => unknown) | null = null;

export function rememberUndo(run: () => unknown): void {
  last = run;
}

/** Cette action n'est plus proposée (message fermé, écran quitté). */
export function forgetUndo(run: (() => unknown) | undefined): void {
  if (run && last === run) last = null;
}

/** Défait la dernière action ; `false` s'il n'y a rien à défaire. */
export function undoLast(): boolean {
  const run = last;
  last = null;
  if (!run) return false;
  void run();
  return true;
}
