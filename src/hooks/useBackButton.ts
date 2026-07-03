import { useEffect, useRef } from 'react';

/**
 * Fait du bouton retour (Android / navigateur) un « retour d'un niveau » dans
 * l'app au lieu de fermer la PWA — la navigation étant un simple état React,
 * sans ça le premier appui sur retour quitte l'application.
 *
 * Mécanisme : une entrée d'historique sentinelle est maintenue tant qu'on n'est
 * pas à l'écran racine. La dépiler (popstate) appelle `onBack()`, qui ramène
 * l'écran à son parent ; si on n'est toujours pas à la racine, la sentinelle
 * est re-poussée. Le retour programmatique à la racine retire la sentinelle
 * sans déclencher `onBack` (le popstate qui suit est le nôtre, pas l'utilisateur).
 */
export function useBackButton(screenKey: string, isRoot: boolean, onBack: () => void): void {
  const pushed = useRef(false);
  const ignoreNextPop = useRef(false);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (isRoot) {
      if (pushed.current) {
        ignoreNextPop.current = true;
        pushed.current = false;
        history.back();
      }
      return;
    }
    if (!pushed.current) {
      history.pushState({ appNav: true }, '');
      pushed.current = true;
    }
  }, [screenKey, isRoot]);

  useEffect(() => {
    function onPop() {
      if (ignoreNextPop.current) {
        ignoreNextPop.current = false;
        return;
      }
      pushed.current = false;
      onBackRef.current();
    }
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
