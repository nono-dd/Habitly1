import { addDays, format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, Pause } from '../db/types.ts';
import { dayKey } from './frequency.ts';

/**
 * Pauses d'une habitude (pur). « Passer un jour » n'est qu'une pause d'une
 * journée : une seule notion, donc une seule règle à appliquer partout — rien
 * n'est attendu un jour en pause (cf. `expectedDays`).
 *
 * Les listes restent triées et sans chevauchement : les pauses qui se touchent
 * fusionnent, passer deux jours de suite donne donc une seule date de reprise.
 */

/** Lendemain d'un jour `yyyy-MM-dd`. */
export const nextDayKey = (key: string) => dayKey(addDays(parseISO(key), 1));

const pause = (from: string, until: string | undefined): Pause =>
  until === undefined ? { from } : { from, until };

/** La pause qui couvre ce jour, s'il y en a une. */
export function pauseOn(habit: Pick<Habit, 'pauses'>, key: string): Pause | undefined {
  return habit.pauses?.find((p) => p.from <= key && (p.until === undefined || key < p.until));
}

/** Ajoute une pause ; `until` est le jour de REPRISE, absent = sans date de fin. */
export function addPause(pauses: Pause[] | undefined, from: string, until?: string): Pause[] {
  const sorted = [...(pauses ?? []), pause(from, until)].sort((a, b) => (a.from < b.from ? -1 : 1));
  const merged: Pause[] = [];
  for (const p of sorted) {
    const last = merged.at(-1);
    if (!last || (last.until !== undefined && last.until < p.from)) {
      merged.push(p);
    } else if (last.until !== undefined && (p.until === undefined || p.until > last.until)) {
      merged[merged.length - 1] = pause(last.from, p.until);
    }
  }
  return merged;
}

/** Retire une période des pauses, en coupant celle qui la contient. Sans `until` :
 *  tout ce qui suit `from`, c'est-à-dire reprendre l'habitude ce jour-là. */
export function removePause(pauses: Pause[] | undefined, from: string, until?: string): Pause[] {
  return (pauses ?? []).flatMap((p) => {
    const kept: Pause[] = [];
    if (p.from < from) {
      kept.push(pause(p.from, p.until !== undefined && p.until < from ? p.until : from));
    }
    if (until !== undefined && (p.until === undefined || p.until > until)) {
      kept.push(pause(p.from > until ? p.from : until, p.until));
    }
    return kept;
  });
}

/** Ce que la ligne d'une habitude dit de sa pause, le jour `key`. */
export function describePause(p: Pause, key: string, todayKey: string): string {
  if (key !== todayKey) return 'En pause ce jour-là';
  if (p.until === undefined) return 'En pause';
  if (p.until === nextDayKey(todayKey)) return 'En pause aujourd’hui';
  return `En pause, reprise le ${format(parseISO(p.until), 'd MMM', { locale: fr })}`;
}
