import { useEffect, useState } from 'react';
import { isSameDay } from 'date-fns';
import { msUntilNextDay } from '../lib/frequency.ts';

/**
 * Date « aujourd'hui » réactive : la référence renvoyée ne change QUE lorsque
 * le jour calendaire change. Sans ce hook, un écran monté la veille (PWA
 * laissée ouverte, onglet ressorti de veille) continue d'afficher — et
 * d'enregistrer les check-ins — sur le mauvais jour.
 *
 * Deux déclencheurs complémentaires :
 * - un timeout jusqu'à minuit (re-armé chaque jour) pour l'app au premier plan ;
 * - `visibilitychange`, car les timers sont throttlés/suspendus en arrière-plan
 *   (le réveil de la PWA passe par là, pas par le timeout).
 */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    let timer = 0;
    // Ne change la référence que si le jour a réellement changé : les memos qui
    // dépendent de `today` ne sont pas recalculés pour rien.
    const refresh = () => {
      setToday((prev) => (isSameDay(prev, new Date()) ? prev : new Date()));
    };
    const arm = () => {
      timer = window.setTimeout(() => {
        refresh();
        arm();
      }, msUntilNextDay(new Date()));
    };
    arm();
    // Un écran gardé en mémoire reprend ici : minuit a pu passer pendant qu'il était caché.
    refresh();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return today;
}
