import type { Habit, TrackingType } from '../db/types.ts';
import { nextDayKey } from './pauses.ts';
type Config = Pick<Habit, 'tracking' | 'trackingVersions'>;

export function knownTracking(h: Config, key: string) {
  const versions = h.trackingVersions ?? [];
  for (let i = versions.length - 1; i >= 0; i--) {
    if (versions[i]!.from <= key) return versions[i]!.tracking;
  }
  return undefined;
}
export function trackingOn(h: Config, key: string): TrackingType {
  return knownTracking(h, key) ?? h.tracking ?? { type: 'BOOLEAN' };
}
export function reviseTracking(
  h: Config,
  tracking: TrackingType | undefined,
  today: string,
  recorded: boolean,
) {
  if (!tracking || JSON.stringify(h.tracking) === JSON.stringify(tracking)) return {};
  const from = recorded ? nextDayKey(today) : today;
  const versions = (h.trackingVersions ?? []).filter((v) => v.from < from);
  if (recorded && !versions.length)
    versions.push({ from: today, tracking: h.tracking ?? { type: 'BOOLEAN' } });
  return { trackingVersions: [...versions, { from, tracking }] };
}
export function archivedOn(h: Habit, key: string) {
  return !!(
    (h.archived && h.archivedFrom && key >= h.archivedFrom) ||
    h.archivePeriods?.some((p) => p.from <= key && (!p.until || key < p.until))
  );
}
