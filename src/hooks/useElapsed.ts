import { useEffect, useState } from 'react';
import type { Habit } from '../db/types.ts';
import { timerElapsedMs, timerState } from '../lib/tracking.ts';

/** Temps couru, relu tant que le chronomètre tourne. */
export function useElapsed(h: Habit): number {
  const [, tick] = useState(0);
  const running = h.activeTimerStartedAt !== null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return timerState(h) === 'idle' ? 0 : timerElapsedMs(h, new Date());
}
