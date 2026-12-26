import { useState } from 'react';

const DISMISSED_KEY = 'habit-tracker:yearRecapDismissed';

/** Le bilan de l'année proposé sur l'accueil, jusqu'à ce qu'on l'ouvre ou le masque. */
export function useYearOffer(year: number | null): { offered: boolean; dismiss: () => void } {
  const [last, setLast] = useState(() => localStorage.getItem(DISMISSED_KEY));
  return {
    offered: year !== null && last !== String(year),
    dismiss: () => {
      localStorage.setItem(DISMISSED_KEY, String(year));
      setLast(String(year));
    },
  };
}
