import { useState } from 'react';

const DISMISSED_KEY = 'habit-tracker:yesterdayDismissed';

/** Le rappel d'hier, masqué pour la journée : demain, « hier » sera un autre jour. */
export function useYesterdayNudge(todayKey: string): { dismissed: boolean; dismiss: () => void } {
  const [day, setDay] = useState(() => localStorage.getItem(DISMISSED_KEY));
  return {
    dismissed: day === todayKey,
    dismiss: () => {
      localStorage.setItem(DISMISSED_KEY, todayKey);
      setDay(todayKey);
    },
  };
}
