// Node 22+ : node --experimental-strip-types scripts/benchmark-regularity.mjs
// Données synthétiques, aucune base utilisateur. Médiane de 5 mesures après échauffement.
import { performance } from 'node:perf_hooks';
import { subDays } from 'date-fns';
import { dayKey } from '../src/lib/frequency.ts';
import { closedWeeklyRegularity, closedWeekdayRates, fixedDayRatio, firstCountedDays } from '../src/lib/regularity.ts';
import { habitCorrelations } from '../src/lib/correlations.ts';
import { createHash } from 'node:crypto';

const ref = new Date(2026, 11, 28, 12);
const days = 1825;
const habits = Array.from({ length: 30 }, (_, i) => ({
  id: `h${i}`, name: `Habitude ${i}`, icon: 'sun', color: '#1b3df2',
  createdAt: subDays(ref, days).toISOString(), archived: false,
  activeTimerStartedAt: null, tracking: { type: 'BOOLEAN' },
  frequency: i % 7 === 0 ? { type: 'TIMES_PER_WEEK', times: 3 } : { type: 'DAILY' },
}));
const byHabit = new Map(habits.map((h, i) => [h.id, new Map(Array.from({ length: days }, (_, j) => {
  const date = dayKey(subDays(ref, j + 1));
  return [date, { id: `${h.id}-${date}`, habitId: h.id, date, createdAt: `${date}T10:00:00Z` }];
}).filter((_, j) => (j + i) % 3 !== 0))]));
const cases = {
  semaine: () => closedWeeklyRegularity(habits, byHabit, ref),
  jours: () => closedWeekdayRates(habits, byHabit, ref, 90),
  calendrier: () => { const firstDays = firstCountedDays(habits, byHabit); return Array.from({ length: 90 }, (_, i) => fixedDayRatio(habits, byHabit, subDays(ref, i + 1), ref, firstDays)); },
  correlations: () => habitCorrelations(habits, byHabit, ref),
};
console.log(JSON.stringify({ habits: habits.length, logs: [...byHabit.values()].reduce((n, m) => n + m.size, 0), days }));
for (const [name, run] of Object.entries(cases)) {
  const hash = createHash('sha256').update(JSON.stringify(run())).digest('hex').slice(0, 16);
  const samples = [];
  for (let i = 0; i < 5; i++) { const start = performance.now(); run(); samples.push(performance.now() - start); }
  samples.sort((a, b) => a - b);
  console.log(JSON.stringify({ name, medianMs: +samples[2].toFixed(2), hash }));
}
