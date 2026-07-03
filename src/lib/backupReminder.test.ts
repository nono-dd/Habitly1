import { describe, it, expect } from 'vitest';
import { needsBackupReminder, BACKUP_REMINDER_DAYS } from './backupReminder.ts';

const NOW = new Date('2026-07-01T12:00:00');

function daysAgo(n: number): string {
  const d = new Date(NOW);
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

describe('needsBackupReminder', () => {
  it('ne rappelle pas juste après un export', () => {
    expect(needsBackupReminder(daysAgo(0), daysAgo(400), NOW)).toBe(false);
    expect(needsBackupReminder(daysAgo(BACKUP_REMINDER_DAYS - 1), null, NOW)).toBe(false);
  });

  it('rappelle une fois le seuil atteint', () => {
    expect(needsBackupReminder(daysAgo(BACKUP_REMINDER_DAYS), null, NOW)).toBe(true);
    expect(needsBackupReminder(daysAgo(90), null, NOW)).toBe(true);
  });

  it("sans export : la première ouverture sert de référence", () => {
    expect(needsBackupReminder(null, daysAgo(BACKUP_REMINDER_DAYS), NOW)).toBe(true);
    expect(needsBackupReminder(null, daysAgo(3), NOW)).toBe(false);
  });

  it('le dernier export prime sur la première ouverture', () => {
    expect(needsBackupReminder(daysAgo(2), daysAgo(365), NOW)).toBe(false);
  });

  it('reste silencieux sur des références absentes ou invalides', () => {
    expect(needsBackupReminder(null, null, NOW)).toBe(false);
    expect(needsBackupReminder('pas-une-date', null, NOW)).toBe(false);
  });
});
