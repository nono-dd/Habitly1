import { describe, it, expect } from 'vitest';
import type { Habit, HabitLog, StoredPrivateHabit } from '../db/types.ts';
import { dueReminders, duePrivateReminders, reminderKey, reminderWindowStart, pruneNotifiedKeys } from './reminders.ts';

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

  it('rien pendant une pause ; le rappel revient le jour de la reprise', () => {
    const pauses = (from: string, until?: string) => habit({ pauses: [until ? { from, until } : { from }] });
    expect(dueReminders([pauses('2026-06-20')], noLogs, now, new Set())).toEqual([]);
    expect(dueReminders([pauses('2026-06-29', '2026-06-30')], noLogs, now, new Set())).toEqual([]);
    expect(dueReminders([pauses('2026-06-20', '2026-06-29')], noLogs, now, new Set())).toHaveLength(1);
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

describe('dueReminders — « 2 fois par semaine »', () => {
  it('remonte assez loin pour la semaine et pour le mois', () => {
    expect(reminderWindowStart(new Date(2026, 6, 15))).toBe('2026-07-01');
    expect(reminderWindowStart(new Date(2026, 6, 2))).toBe('2026-06-29'); // semaine à cheval
  });

  it('se tait une fois l’habitude terminée, ou hors de ses dates', () => {
    const now = new Date(2026, 6, 15, 23, 0);
    const due = (over: Partial<Habit>) => dueReminders([habit(over)], new Map(), now, new Set()).length;
    expect(due({ endDate: '2026-07-15' })).toBe(1);
    expect(due({ endDate: '2026-07-14' })).toBe(0);
    expect(due({ frequency: { type: 'EVERY_N_DAYS', every: 2, from: '2026-07-13' } })).toBe(1);
    expect(due({ frequency: { type: 'EVERY_N_DAYS', every: 2, from: '2026-07-14' } })).toBe(0);
  });

  const twice = habit({ frequency: { type: 'TIMES_PER_WEEK', times: 2 } });
  const thursday = new Date(2026, 6, 2, 9, 30);
  const on = (...dates: string[]) => logs(dates.map((date) => ({ ...logToday, id: date, date })));

  it('rappelle tant que la semaine n’est pas tenue, puis se tait', () => {
    expect(dueReminders([twice], on('2026-06-29'), thursday, new Set())).toHaveLength(1);
    expect(dueReminders([twice], on('2026-06-29', '2026-07-01'), thursday, new Set())).toEqual([]);
  });

  it('rien si la séance du jour est faite', () => {
    expect(dueReminders([twice], on('2026-07-02'), thursday, new Set())).toEqual([]);
  });
});

describe('duePrivateReminders — sans la clé', () => {
  const row = (over: Partial<StoredPrivateHabit> = {}): StoredPrivateHabit => ({
    id: 'p', createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
    iv: 'iv', cipher: 'illisible', reminder: { time: '09:00', frequency: { type: 'DAILY' } },
    ...over,
  });
  const entry = (date: string) => ({ id: date, habitId: 'p', date });

  it('part à l’heure dite, une seule fois', () => {
    expect(duePrivateReminders([row()], [], now, new Set())).toEqual(['p']);
    expect(duePrivateReminders([row()], [], new Date(2026, 5, 29, 8, 59), new Set())).toEqual([]);
    expect(duePrivateReminders([row()], [], now, new Set([reminderKey('p', now)]))).toEqual([]);
  });

  it('se tait si l’habitude est saisie, archivée, sans rappel ou non prévue', () => {
    const { reminder: _reminder, ...silent } = row();
    const tuesday = { time: '09:00', frequency: { type: 'SPECIFIC_DAYS' as const, days: [2 as const] } };
    expect(duePrivateReminders([row()], [entry('2026-06-29')], now, new Set())).toEqual([]);
    expect(duePrivateReminders([row({ archived: true }), silent], [], now, new Set())).toEqual([]);
    expect(duePrivateReminders([row({ reminder: tuesday })], [], now, new Set())).toEqual([]);
  });

  it('« 2 fois par semaine » : se tait une fois la semaine tenue', () => {
    const thursday = new Date(2026, 6, 2, 9, 30);
    const twice = row({ reminder: { time: '09:00', frequency: { type: 'TIMES_PER_WEEK', times: 2 } } });
    expect(duePrivateReminders([twice], [entry('2026-06-29')], thursday, new Set())).toEqual(['p']);
    expect(duePrivateReminders([twice], [entry('2026-06-29'), entry('2026-06-30')], thursday, new Set())).toEqual([]);
  });
});
