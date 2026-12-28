import { useSyncExternalStore } from 'react';
import { createStore, type Store } from '../lib/store.ts';

const KEY = 'habit-tracker:dailyReminder';
export const DEFAULT_REMINDER = '21:30';

export interface DailyReminder {
  on: boolean;
  /** HH:mm ; gardée quand le rappel est coupé. */
  time: string;
}

let store: Store<DailyReminder> | undefined;

function read(): DailyReminder {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<DailyReminder> | null;
    if (saved && typeof saved.time === 'string' && /^\d{2}:\d{2}$/.test(saved.time)) return { on: saved.on === true, time: saved.time };
  } catch {
    // Réglage illisible : on repart de la valeur d'origine.
  }
  return { on: false, time: DEFAULT_REMINDER };
}

const get = () => (store ??= createStore(read()));

/** Rappel de l'application entière, une fois par jour ; propre à l'appareil. */
export function useDailyReminder(): [DailyReminder, (next: DailyReminder) => void] {
  const value = useSyncExternalStore((listener) => get().subscribe(listener), () => get().get());
  return [
    value,
    (next) => {
      localStorage.setItem(KEY, JSON.stringify(next));
      get().set(next);
    },
  ];
}
