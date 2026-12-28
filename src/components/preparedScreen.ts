import { createElement, lazy, useState, type ComponentType } from 'react';

/**
 * Un écran téléchargé à part, que l'on peut préparer avant de l'ouvrir.
 *
 * `lazy` seul ne suffit pas : même son fichier déjà là, il fait passer React par un
 * écran d'attente, qui reste affiché environ 300 ms. Préparé, l'écran s'ouvre donc
 * directement ; `lazy` ne sert plus que s'il est demandé trop tôt.
 */
export function preparedScreen<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let loaded: ComponentType<Props> | undefined;
  let pending: Promise<ComponentType<Props>> | undefined;
  const prepare = () => {
    if (loaded) return Promise.resolve(loaded);
    // Un clic pendant le préchargement partage la même promesse. Une tentative
    // de préchargement en échec ne doit pas condamner le premier vrai accès.
    return pending ??= load().then(component => (loaded = component)).finally(() => { pending = undefined; });
  };
  const Lazy = lazy(async () => ({ default: await prepare() })) as unknown as ComponentType<Props>;

  function Screen(props: Props) {
    // Choisi une fois : en changer en cours de route viderait un formulaire entamé.
    const [Shown] = useState(() => ({ current: loaded ?? Lazy }));
    return createElement(Shown.current, props);
  }
  return Object.assign(Screen, { prepare });
}

/** Prépare les écrans un par moment libre — d'un bloc, ils gèleraient un petit téléphone —
 *  puis appelle `onReady`. Rend de quoi arrêter. */
export function prepareWhenIdle(screens: { prepare: () => Promise<unknown> }[], onReady: () => void): () => void {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData || connection?.effectiveType === '2g' || connection?.effectiveType === 'slow-2g') {
    // Le service worker conserve son précache hors ligne ; on évite simplement
    // d'exécuter du JS secondaire avant que l'utilisateur en ait besoin.
    return () => {};
  }
  const queue = [...screens];
  const whenIdle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 200));
  const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
  let stopped = false;
  let allReady = true;
  let handle = 0;
  const next = async () => {
    const screen = queue.shift();
    try {
      await screen?.prepare();
    } catch { allReady = false; } // L'échec d'un écran ne bloque pas les suivants.
    if (stopped) return;
    if (queue.length > 0) handle = whenIdle(next);
    else if (allReady) onReady();
  };
  handle = whenIdle(next);
  return () => {
    stopped = true;
    cancelIdle(handle);
  };
}
