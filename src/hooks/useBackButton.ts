import { useEffect, useRef } from 'react';

/**
 * Fait du bouton retour (Android / navigateur) un « retour d'un niveau » dans l'app
 * au lieu de la fermer : la navigation est un simple état React, que l'historique
 * ignore.
 *
 * L'app garde donc dans l'historique une entrée par NIVEAU ouvert : la profondeur de
 * l'écran, plus une par feuille affichée (`useBackLayer`). Un retour du navigateur
 * ferme la feuille du dessus, sinon remonte d'un écran. À l'inverse, fermer depuis
 * l'interface retire les entrées devenues inutiles.
 *
 * Chaque entrée porte son numéro (`appNav`) : on sait ainsi où l'on a atterri, même
 * après un « suivant » ou un rechargement.
 */
interface Handler {
  current: () => void;
}

const layers: Handler[] = [];
/** L'app elle-même ; sans elle (tests d'un composant), l'historique reste intact. */
let app: { depth: number; onBack: Handler } | null = null;
let position = 0;
/** `history.go` est asynchrone : on attend son `popstate` avant tout autre geste. */
let moving = false;
let planned = false;

/** Différé et groupé : une feuille se ferme souvent en même temps que l'écran change,
 *  et seul le résultat final compte. */
function planSync() {
  if (planned) return;
  planned = true;
  window.setTimeout(() => {
    planned = false;
    if (!app || moving) return;
    const wanted = app.depth + layers.length;
    if (position > wanted) {
      moving = true;
      history.go(wanted - position);
    }
    while (position < wanted) history.pushState({ appNav: ++position }, '');
  }, 0);
}

function readPosition(state: unknown): number {
  const saved = (state as { appNav?: unknown } | null)?.appNav;
  return typeof saved === 'number' ? saved : 0;
}

function handlePop(event: PopStateEvent) {
  const landed = readPosition(event.state);
  const byUser = !moving && landed < position;
  moving = false;
  position = landed;
  if (byUser) (layers.at(-1) ?? app?.onBack)?.current();
  // L'écran a pu refuser de partir (saisie non enregistrée) : son entrée revient.
  planSync();
}

/** @param depth nombre d'écrans à remonter pour revenir à l'accueil (0 = accueil). */
export function useBackButton(depth: number, onBack: () => void): void {
  const handler = useRef(onBack);
  handler.current = onBack;

  useEffect(() => {
    app = { depth, onBack: handler };
    planSync();
  }, [depth]);

  useEffect(() => {
    position = readPosition(history.state);
    window.addEventListener('popstate', handlePop);
    return () => {
      window.removeEventListener('popstate', handlePop);
      app = null;
      moving = false;
    };
  }, []);
}

/** Un niveau de plus au-dessus de l'écran tant que `active` : feuille, dialogue. */
export function useBackLayer(onBack: () => void, active = true): void {
  const handler = useRef(onBack);
  handler.current = onBack;

  useEffect(() => {
    if (!active) return;
    layers.push(handler);
    planSync();
    return () => {
      layers.splice(layers.lastIndexOf(handler), 1);
      planSync();
    };
  }, [active]);
}
