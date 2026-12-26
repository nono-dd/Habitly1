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
  const prepare = async () => (loaded = await load());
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
  const queue = [...screens];
  const whenIdle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 200));
  const cancelIdle = window.cancelIdleCallback ?? window.clearTimeout;
  let stopped = false;
  let handle = 0;
  const next = async () => {
    const screen = queue.shift();
    try {
      await screen?.prepare();
    } catch {
      return; // Hors ligne : chaque écran réessaiera à son ouverture.
    }
    if (stopped) return;
    if (queue.length > 0) handle = whenIdle(next);
    else onReady();
  };
  handle = whenIdle(next);
  return () => {
    stopped = true;
    cancelIdle(handle);
  };
}
