import { startOfDay, subDays, addDays, parseISO } from 'date-fns';
import type { Habit, HabitLog } from '../db/types.ts';
import { isHabitDueOn, dayKey } from './frequency.ts';

/**
 * PHASE 2 — logique de streaks (cf. docs/streak-badges-spec.md).
 * Fonctions pures, sans React ni Dexie, testées séparément.
 * Les streaks ne sont JAMAIS stockés : toujours recalculés depuis les HabitLog.
 */

/** Un jour est-il « attendu » pour cette habitude ? (réutilise la fréquence). */
export function isExpectedDay(date: Date, habit: Habit): boolean {
  return isHabitDueOn(habit.frequency, date);
}

/** Plus ancienne date de log (les `date` sont des clés ISO triables lexicalement). */
function earliestLogDate(logs: HabitLog[]): string {
  return logs.reduce((min, l) => (l.date < min ? l.date : min), logs[0]!.date);
}

/**
 * Streak actuel. Règle clé : **aujourd'hui ne casse jamais le streak**, même sans
 * check-in. On remonte les jours attendus depuis aujourd'hui ; le premier jour
 * attendu manqué *dans le passé* arrête le comptage.
 */
export function getCurrentStreak(habit: Habit, logs: HabitLog[]): number {
  if (logs.length === 0) return 0;
  const logged = new Set(logs.map((l) => l.date));
  // Plancher de sécurité : inutile de remonter avant le premier log (et évite toute
  // boucle infinie si une habitude n'a aucun jour attendu).
  const floor = startOfDay(parseISO(earliestLogDate(logs))).getTime();

  let cursor = startOfDay(new Date());
  let streak = 0;
  let isToday = true;

  while (cursor.getTime() >= floor) {
    if (isExpectedDay(cursor, habit)) {
      if (logged.has(dayKey(cursor))) {
        streak++;
      } else if (!isToday) {
        break; // jour attendu manqué dans le passé → streak cassé ici
      }
      // sinon (aujourd'hui sans log) : grâce, on continue sans casser ni incrémenter
    }
    cursor = subDays(cursor, 1);
    isToday = false;
  }
  return streak;
}

/**
 * Meilleur streak historique. Rescan complet du premier log à aujourd'hui, sans
 * cache (à l'échelle perso c'est instantané et ça évite toute désynchro).
 */
export function getBestStreak(habit: Habit, logs: HabitLog[]): number {
  if (logs.length === 0) return 0;
  const logged = new Set(logs.map((l) => l.date));
  const today = startOfDay(new Date());
  const todayTime = today.getTime();

  let best = 0;
  let current = 0;
  let d = startOfDay(parseISO(earliestLogDate(logs)));

  while (d.getTime() <= todayTime) {
    if (isExpectedDay(d, habit)) {
      if (logged.has(dayKey(d))) {
        current++;
        if (current > best) best = current;
      } else if (d.getTime() < todayTime) {
        current = 0;
      }
    }
    d = addDays(d, 1);
  }
  return best;
}

/**
 * Jours attendus manqués entre l'avant-dernier et le dernier log (pour le badge
 * comeback). On compte les jours *attendus*, pas les jours calendaires : un écart
 * vendredi → lundi sur une habitude lun/mer/ven n'est pas une pause.
 */
export function missedExpectedDaysBeforeLastLog(habit: Habit, logs: HabitLog[]): number {
  if (logs.length < 2) return 0;
  const sorted = [...logs].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const prev = startOfDay(parseISO(sorted[sorted.length - 2]!.date));
  const last = startOfDay(parseISO(sorted[sorted.length - 1]!.date)).getTime();

  let missed = 0;
  for (let d = addDays(prev, 1); d.getTime() < last; d = addDays(d, 1)) {
    if (isExpectedDay(d, habit)) missed++;
  }
  return missed;
}

export interface HabitStats {
  current: number;
  best: number;
  total: number;
}

/** Raccourci : les trois métriques d'un coup. */
export function getHabitStats(habit: Habit, logs: HabitLog[]): HabitStats {
  return {
    current: getCurrentStreak(habit, logs),
    best: getBestStreak(habit, logs),
    total: logs.length,
  };
}
