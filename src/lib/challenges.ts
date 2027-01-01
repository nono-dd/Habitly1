import { format, parse, startOfMonth, endOfMonth, addDays, startOfDay, differenceInCalendarDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Challenge, Habit, HabitLog } from '../db/types.ts';
import { isDayComplete, logsByDate } from './tracking.ts';
import { dayKey } from './frequency.ts';

/**
 * Défis mensuels — logique pure, testée (persistance dans hooks/useChallenges).
 * Même mécanique de progression que les objectifs QUALITATIVE : on recompte les
 * jours « complets » (cf. isDayComplete) depuis les HabitLog, rien n'est stocké.
 * Contrairement aux objectifs, on compte les jours FAITS dans le mois, pas un
 * taux sur les jours attendus : « 20 jours de méditation en novembre » se lit
 * comme un cumul, la fréquence de l'habitude n'entre pas en jeu.
 */

export type ChallengeStatus = 'upcoming' | 'ongoing' | 'success' | 'failed';

export interface ChallengeProgress {
  done: number;
  target: number;
  pct: number;
  status: ChallengeStatus;
  /** Jours restants dans le mois (0 hors « ongoing »). */
  daysLeft: number;
  /** Le mieux qu'on puisse encore faire ce mois-là ; sous `target`, le défi est hors de portée. */
  best: number;
}

/** Premier jour du mois « yyyy-MM » (heure locale). */
function monthStart(month: string): Date {
  return startOfMonth(parse(month, 'yyyy-MM', new Date()));
}

/** Mois courant au format « yyyy-MM ». */
export function currentMonth(ref: Date): string {
  return format(ref, 'yyyy-MM');
}

/** Libellé lisible, ex. « novembre 2026 ». */
export function monthLabel(month: string): string {
  return format(monthStart(month), 'MMMM yyyy', { locale: fr });
}

/**
 * Progression d'un défi. Un défi réussi le reste même si le mois n'est pas
 * fini (succès dès que la cible est atteinte) ; il n'échoue qu'une fois le
 * mois terminé sans avoir atteint la cible.
 */
export function challengeProgress(
  challenge: Challenge,
  habit: Habit | undefined,
  logs: HabitLog[],
  today: Date,
): ChallengeProgress {
  const start = monthStart(challenge.month);
  const end = endOfMonth(start);
  const ref = startOfDay(today);

  let done = 0;
  if (habit) {
    const byDate = logsByDate(logs);
    for (let d = start; d.getTime() <= end.getTime() && d <= ref; d = addDays(d, 1)) {
      if (isDayComplete(habit, byDate.get(dayKey(d)))) done++;
    }
  }

  const target = challenge.targetDays;
  const nowMonth = currentMonth(today);
  let status: ChallengeStatus;
  if (done >= target) status = 'success';
  else if (challenge.month > nowMonth) status = 'upcoming';
  else if (challenge.month < nowMonth) status = 'failed';
  else status = 'ongoing';

  const room = challengeRoom(habit, logs, challenge.month, today);
  return {
    done,
    target,
    pct: target === 0 ? 0 : Math.min(100, Math.round((done / target) * 100)),
    status,
    daysLeft: status === 'ongoing' ? differenceInCalendarDays(end, ref) + 1 : 0,
    best: room.done + room.left,
  };
}

/** Ce qui est déjà fait ce mois-là, et combien de jours peuvent encore l'être. Sans
 *  habitude choisie, rien n'est fait : reste la longueur du mois. */
export function challengeRoom(
  habit: Habit | undefined,
  logs: HabitLog[],
  month: string,
  today: Date,
): { done: number; left: number } {
  const start = monthStart(month);
  const end = endOfMonth(start);
  const ref = startOfDay(today).getTime();
  const byDate = logsByDate(logs);
  let done = 0;
  let left = 0;
  for (let d = start; d.getTime() <= end.getTime(); d = addDays(d, 1)) {
    if (d.getTime() <= ref && habit && isDayComplete(habit, byDate.get(dayKey(d)))) done++;
    else if (d.getTime() >= ref) left++;
  }
  return { done, left };
}

/** Tri d'affichage : en cours et à venir d'abord (mois croissant), puis les
 *  mois passés du plus récent au plus ancien. */
export function sortChallenges(challenges: Challenge[], today: Date): Challenge[] {
  const nowMonth = currentMonth(today);
  const current = challenges.filter((c) => c.month >= nowMonth);
  const past = challenges.filter((c) => c.month < nowMonth);
  current.sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  past.sort((a, b) => (a.month > b.month ? -1 : a.month < b.month ? 1 : 0));
  return [...current, ...past];
}
