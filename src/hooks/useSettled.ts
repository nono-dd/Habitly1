import { useEffect, useState } from 'react';

/**
 * `value`, mais seulement une fois calme depuis `delay` ms. Une ligne qui change de place
 * à l'instant où on la coche met la suivante sous le doigt : au deuxième appui, on
 * cocherait autre chose. Un autre `context` (jour, réglage) s'applique, lui, aussitôt.
 */
export function useSettled<T extends string>(value: T, context: string, delay = 1200): T {
  const [held, setHeld] = useState({ value, context });
  if (held.context !== context) setHeld({ value, context });

  useEffect(() => {
    if (held.value === value) return;
    const id = window.setTimeout(() => setHeld({ value, context }), delay);
    return () => window.clearTimeout(id);
  }, [held, value, context, delay]);

  return held.context === context ? held.value : value;
}
