import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import { dueReminders, reminderKey, pruneNotifiedKeys } from './reminders.ts';

/** Lundi 29 juin 2026, 09:30 heure locale. */
const now = new Date(2026, 5, 29, 9, 30);

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h', name: 'Méditation', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' }, activeTimerStartedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, reminderTime: '09:00',
  ...over,
});

const logToday: HabitLog = {
  id: 'l', habitId: 'h', date: '2026-06-29', createdAt: '2026-06-29T07:00:00.000Z',
};

const noLogs = new Map<string, HabitLog[]>();
const logs = (l: HabitLog[]) => new Map([['h', l]]);

describe('dueReminders', () => {
  it('notifie une habitude dont l’heure est passée et rien n’est fait', () => {
    expect(dueReminders([habit()], noLogs, now, new Set()).map((h) => h.id)).toEqual(['h']);
  });

  it('rien avant l’heure du rappel', () => {
    expect(dueReminders([habit({ reminderTime: '21:00' })], noLogs, now, new Set())).toEqual([]);
  });

  it('rien sans rappel configuré ou si archivée', () => {
    const { reminderTime: _omitted, ...rest } = habit();
    expect(dueReminders([rest as Habit], noLogs, now, new Set())).toEqual([]);
    expect(dueReminders([habit({ archived: true })], noLogs, now, new Set())).toEqual([]);
  });

  it('rien si l’habitude est déjà faite aujourd’hui', () => {
    expect(dueReminders([habit()], logs([logToday]), now, new Set())).toEqual([]);
  });

  it('QUANTITY : un log sous l’objectif ne compte pas comme fait → rappel', () => {
    const q = habit({ tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } });
    expect(dueReminders([q], logs([{ ...logToday, value: 0.5 }]), now, new Set())).toHaveLength(1);
    expect(dueReminders([q], logs([{ ...logToday, value: 2 }]), now, new Set())).toEqual([]);
  });

  it('rien un jour non attendu (SPECIFIC_DAYS)', () => {
    // mardi/jeudi seulement — le 29 est un lundi
    expect(
      dueReminders([habit({ frequency: { type: 'SPECIFIC_DAYS', days: [2, 4] } })], noLogs, now, new Set()),
    ).toEqual([]);
  });

  it('une seule notification par habitude et par jour', () => {
    const notified = new Set([reminderKey('h', now)]);
    expect(dueReminders([habit()], noLogs, now, notified)).toEqual([]);
  });
});

describe('pruneNotifiedKeys', () => {
  it('ne garde que les clés du jour courant', () => {
    const keys = [reminderKey('h', now), 'h@2026-06-28', 'z@2025-01-01'];
    expect(pruneNotifiedKeys(keys, now)).toEqual(['h@2026-06-29']);
  });
});
