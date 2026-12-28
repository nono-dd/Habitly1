import { describe, expect, it } from 'vitest';
import type { Habit, HabitLog } from '../db/types.ts';
import { closedWeeklyRegularity, fixedDayRatio, closedWeekdayRates, firstCountedDays, regularity } from './regularity.ts';
import { addDays, subDays } from 'date-fns';

const habit:Habit={id:'h',name:'Lire',icon:'book',color:'#1b3df2',createdAt:'2026-06-01T09:00:00',archived:false,activeTimerStartedAt:null,frequency:{type:'DAILY'},tracking:{type:'BOOLEAN'}};
const ref=new Date('2026-06-15T12:00:00');
const logs=(dates:string[])=>new Map([['h',new Map(dates.map(date=>[date,{id:date,date,createdAt:date,habitId:'h'} satisfies HabitLog]))]]);
describe('Progression définitive',()=>{
  it('exclut les quotas des jours fixes, ainsi que le jour courant',()=>{
    const flexible:Habit={...habit,frequency:{type:'TIMES_PER_WEEK',times:3}};
    expect(fixedDayRatio([flexible],logs(['2026-06-14']),new Date('2026-06-14T12:00:00'),ref)).toBeNull();
    expect(fixedDayRatio([habit],logs(['2026-06-15']),ref,ref)).toBeNull();
    expect(fixedDayRatio([habit],logs(['2026-06-14']),new Date('2026-06-14T12:00:00'),ref)).toBe(100);
  });
  it('calcule les seules semaines closes avec quota ajusté et sans répartition mensuelle',()=>{
    const flexible:Habit={...habit,frequency:{type:'TIMES_PER_WEEK',times:3},pauses:[{from:'2026-06-11',until:'2026-06-13'}]};
    const entries=logs(['2026-06-08','2026-06-09','2026-06-15']);
    expect(closedWeeklyRegularity([flexible],entries,ref,1)[0]?.pct).toBe(100);
    expect(closedWeeklyRegularity([{...habit,frequency:{type:'TIMES_PER_MONTH',times:10}}],entries,ref,1)[0]?.pct).toBeNull();
  });
  it('ne transforme pas les quotas en échecs du dimanche et ne compte pas aujourd’hui',()=>{
    const flexible:Habit={...habit,frequency:{type:'TIMES_PER_WEEK',times:3}};
    expect(closedWeekdayRates([flexible],logs([]),ref,7).every(x=>x.sampleSize===0)).toBe(true);
    expect(closedWeekdayRates([habit],logs(['2026-06-15']),ref,7).find(x=>x.weekday===1)?.pct).toBe(0);
  });
  it('partage les bornes du même instantané sans changer les verdicts fixes (pause, ancien log, données inconnues)', () => {
    const all: Habit[] = [
      { ...habit, id: 'backdated', createdAt: '2026-06-10T09:00:00', pauses: [{from:'2026-06-11',until:'2026-06-13'}] },
      { ...habit, id: 'legacy', archived: true },
      { ...habit, id: 'quantity', tracking: { type:'QUANTITY', unit:'pages', target:20, inputMode:'manual' } },
      { ...habit, id: 'quota', frequency: {type:'TIMES_PER_WEEK',times:3} },
    ];
    const byHabit = new Map<string, Map<string, HabitLog>>();
    for (const h of all) {
      byHabit.set(h.id, new Map(['2026-06-05','2026-06-09','2026-06-12','2026-06-14'].map(date => [date, {
        id: `${h.id}-${date}`, habitId:h.id,date,createdAt:date,
        ...(h.id === 'quantity' ? {value:10, ...(date==='2026-06-14' ? {target:10} : {})} : {}),
      }])));
    }
    const first = firstCountedDays(all, byHabit);
    expect(first.get('backdated')).toBe('2026-06-05');
    for (let i = 1; i <= 21; i++) {
      const day = subDays(ref, i);
      let done = 0, expected = 0;
      for (const h of all.filter(h => h.id !== 'quota')) {
        const result = regularity(h, byHabit.get(h.id), addDays(day,1), 1);
        done += result.done; expected += result.expected;
      }
      expect(fixedDayRatio(all,byHabit,day,ref,first)).toBe(expected ? Math.round(done*100/expected) : null);
    }
    byHabit.get('backdated')!.delete('2026-06-05');
    expect(firstCountedDays(all, byHabit).get('backdated')).toBe('2026-06-09');
  });
});
