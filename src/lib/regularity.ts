import { startOfWeek, subDays } from 'date-fns';
import type { Habit, HabitLog } from '../db/types.ts';
import { dayKey, quotaOf, WEEKDAYS_ORDERED, WEEKDAY_LABELS } from './frequency.ts';
import { firstCountedDay, frequencyOn, isOpenDay, historicalResult, quotaFor } from './streaks.ts';

export { quotaFor } from './streaks.ts';
type Entries = ReadonlyMap<string, HabitLog> | undefined;
/** Bornes dérivées d'un instantané : ne jamais les persister ni les réutiliser après mutation. */
export function firstCountedDays(habits: Habit[], byHabit: ReadonlyMap<string, Entries>): Map<string, string> {
  return new Map(habits.map(h => [h.id, firstCountedDay(h, byHabit.get(h.id)?.values())]));
}

export function regularity(h: Habit, entries: Entries, ref: Date, days: number, first = firstCountedDay(h, entries?.values())) {
  const from = dayKey(subDays(ref, days)),
    until = dayKey(ref);
  let expected = 0,
    done = 0,
    unknown = 0;
  const visited = new Set<string>();
  for (let i = 1; i <= days; i++) {
    const d = subDays(ref, i),
      key = dayKey(d);
    if (key < first) break;
    if (h.archived && !h.archivedFrom) {
      unknown++;
      break;
    }
    const q = quotaOf(frequencyOn(d, h));
    if (q) {
      const period = q.period === 'week' ? dayKey(subDays(d, (d.getDay() + 6) % 7)) : key.slice(0, 7);
      if (visited.has(period)) continue;
      visited.add(period);
      const r = quotaFor(h, entries, d, ref, first)!;
      if (r.start < from || r.endExclusive > until) continue;
      if (r.adjustedQuota === null) {
        unknown++;
        continue;
      }
      expected += r.adjustedQuota;
      done += r.credited ?? 0;
    } else if (isOpenDay(d, h)) {
      const value = historicalResult(h, entries?.get(key));
      if (value === null) {
        unknown++;
        continue;
      }
      expected++;
      if (value) done++;
    }
  }
  return { habit: h, done, expected, unknown, pct: expected ? Math.round((100 * done) / expected) : null };
}

/** Indicateur journalier : uniquement les attentes fixes et journées closes. */
/** Verdict fixe évalué une fois, avec la même exclusion des jours inconnus que regularity. */
function fixedVerdict(h: Habit, entries: Entries, date: Date, key: string, first: string): boolean | null {
  if (key < first || (h.archived && !h.archivedFrom) || quotaOf(frequencyOn(date, h)) || !isOpenDay(date, h)) return null;
  return historicalResult(h, entries?.get(key));
}

export function fixedDayRatio(habits:Habit[], byHabit:Map<string,Map<string,HabitLog>>, date:Date, today:Date, firstDays?: ReadonlyMap<string,string>) {
  const key = dayKey(date);
  if(key>=dayKey(today))return null;
  let done=0,expected=0;
  for(const h of habits) {
    const entries = byHabit.get(h.id);
    const verdict = fixedVerdict(h, entries, date, key, firstDays?.get(h.id) ?? firstCountedDay(h, entries?.values()));
    if (verdict === null) continue;
    expected++; if (verdict) done++;
  }
  return expected?Math.round(100*done/expected):null;
}
/** Semaines closes : les quotas mensuels ne sont jamais répartis artificiellement. */
export function closedWeeklyRegularity(habits:Habit[],byHabit:Map<string,Map<string,HabitLog>>,ref:Date,weeks=8, firstDays = firstCountedDays(habits, byHabit)) {
  const end=startOfWeek(ref,{weekStartsOn:1});
  return Array.from({length:weeks},(_,i)=>{
    const offset=weeks-i;
    const until=subDays(end,7*(offset-1));
    let done=0,expected=0;
    for(const h of habits) {
      const r=regularity(h,byHabit.get(h.id),until,7,firstDays.get(h.id));
      done+=r.done;expected+=r.expected;
    }
    return {key:'w-'+offset,label:'S-'+offset,pct:expected?Math.round(100*done/expected):null};
  });
}

export function closedWeekdayRates(habits:Habit[],byHabit:Map<string,Map<string,HabitLog>>,ref:Date,days:number,firstDays = firstCountedDays(habits,byHabit)) {
  return WEEKDAYS_ORDERED.map(weekday=>{
    let done=0,expected=0;
    for(let i=1;i<=days;i++) {
      const date=subDays(ref,i);
      if(date.getDay()!==weekday)continue;
      const key = dayKey(date);
      for(const h of habits) {
        const entries = byHabit.get(h.id);
        const verdict = fixedVerdict(h, entries, date, key, firstDays.get(h.id) ?? firstCountedDay(h, entries?.values()));
        if (verdict === null) continue;
        expected++; if (verdict) done++;
      }
    }
    return {weekday,label:WEEKDAY_LABELS[weekday],pct:expected?Math.round(100*done/expected):0,sampleSize:expected};
  });
}
