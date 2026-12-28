import { describe, expect, it } from 'vitest';
import type { Habit } from '../db/types.ts';
import { todayHabitGroups } from './todayHabitGroups.ts';

function row(id: string, done = false, extras: Partial<Habit> = {}, q: unknown = null) {
  const h: Habit = { id, name:id, icon:'sun',color:'#1B3DF2', createdAt:'2026-01-01T00:00:00Z',archived:false,activeTimerStartedAt:null,frequency:{type:'DAILY'},tracking:{type:'BOOLEAN'},...extras };
  return { h, done, q };
}
const rows = [row('done',true,{moment:'morning'}), row('partial'),row('flex',true,{moment:'evening'},{}),row('timer',true,{activeTimerStartedAt:'2026-01-02T00:00:00Z'}),row('open',false,{moment:'morning'})];
const ids = (result: ReturnType<typeof todayHabitGroups>) => result.groups.flatMap(g => g.rows.map(r => r.h.id));

describe('préférences du nouvel accueil', () => {
  it('masque uniquement les réalisations fixes sans session, puis les révèle', () => {
    const hidden = todayHabitGroups(rows,'hidden',false,false);
    expect(hidden.hiddenCount).toBe(1);
    expect(ids(hidden)).toEqual(['partial','flex','timer','open']);
    expect(ids(todayHabitGroups(rows,'hidden',false,true))).toEqual(['partial','flex','timer','open','done']);
    expect(rows).toHaveLength(5);
  });
  it('place en bas sans duplication et ne dévie pas l’ordre libre', () => {
    expect(ids(todayHabitGroups(rows,'inPlace',false,false))).toEqual(rows.map(r=>r.h.id));
    expect(ids(todayHabitGroups(rows,'bottom',false,false))).toEqual(['partial','flex','timer','open','done']);
  });
  it('groupe les moments explicites seulement, puis les réalisées', () => {
    const result = todayHabitGroups(rows,'bottom',true,false);
    expect(result.groups.map(g=>g.key)).toEqual(['morning','evening','any','done']);
    expect(ids(result)).toEqual(['open','flex','partial','timer','done']);
  });
});
