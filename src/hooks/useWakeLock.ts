import { useEffect } from 'react';

/** Garde l'écran allumé pendant une séance : éteint, le téléphone couperait le son des
 *  changements. Sans effet là où le navigateur ne le permet pas. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (got) => {
          if (over) void got.release();
          else lock = got;
        },
        () => {}, // batterie faible, réglage du téléphone : la séance continue sans
      );
    };
    ask();
    // Le système le relâche dès que l'app passe à l'arrière-plan.
    document.addEventListener('visibilitychange', ask);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [active]);
}
