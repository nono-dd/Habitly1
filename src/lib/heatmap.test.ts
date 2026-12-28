import { describe, it, expect } from 'vitest';
import { subDays, addDays, getDay, startOfDay } from 'date-fns';
import { buildYearHeatmap, buildMonthCalendar, cellIntensity } from './heatmap.ts';
import { dayKey } from './frequency.ts';
import type { Habit, HabitLog } from '../db/types.ts';

const ref = new Date(2026, 5, 29); // lundi

const daily: Habit = {
  id: 'h', name: 'Test', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' }, activeTimerStartedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z', archived: false,
};
const water: Habit = { ...daily, tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } };

const log = (date: string, value?: number): HabitLog => ({
  id: date,
  habitId: 'h',
  date,
  createdAt: `${date}T08:00:00.000Z`,
  ...(value !== undefined ? { value, target: 2 } : {}),
});

/** Reproduit l'alignement « début de grille » de buildYearHeatmap pour pouvoir
 *  cibler des cellules précises dans les assertions. */
function gridStart(reference: Date, weeks: number): Date {
  const today = startOfDay(reference);
  const raw = subDays(today, (weeks - 1) * 7);
  return subDays(raw, (getDay(raw) + 6) % 7);
}

describe('buildYearHeatmap', () => {
  it('génère 53 semaines de 7 jours par défaut', () => {
    const hm = buildYearHeatmap(daily, [], ref);
    expect(hm.weeks).toHaveLength(53);
    hm.weeks.forEach((w) => expect(w.days).toHaveLength(7));
  });

  it('accepte un nombre de semaines réduit, sans changer l’alignement lundi', () => {
    const hm = buildYearHeatmap(daily, [], ref, 8);
    expect(hm.weeks).toHaveLength(8);
    hm.weeks.forEach((w) => expect(w.days).toHaveLength(7));
    expect(getDay(gridStart(ref, 8))).toBe(1);
  });

  it('aligne le début de grille sur un lundi', () => {
    expect(getDay(gridStart(ref, 53))).toBe(1);
  });

  it('le futur est monotone : une fois atteint, on n’en ressort pas', () => {
    const hm = buildYearHeatmap(daily, [], ref);
    const flat = hm.weeks.flatMap((w) => w.days);
    const firstFuture = flat.findIndex((c) => c.state === 'future');
    if (firstFuture >= 0) {
      expect(flat.slice(firstFuture).every((c) => c.state === 'future')).toBe(true);
    }
  });

  it('un jour futur loggé reste "future" (niveau 0), jamais « fait »', () => {
    const start = gridStart(ref, 53);
    const lastDate = addDays(start, 53 * 7 - 1); // dernière cellule de la grille
    const hm = buildYearHeatmap(daily, [log(dayKey(lastDate))], ref);
    const lastCell = hm.weeks[52]!.days[6]!;
    const isFuture = lastDate.getTime() > startOfDay(ref).getTime();
    expect(lastCell.state).toBe(isFuture ? 'future' : 'done');
    if (isFuture) expect(lastCell.level).toBe(0);
  });

  it('marque « fait » (niveau 1) un jour loggé dans le passé, « manqué » (niveau 0) sinon', () => {
    const start = gridStart(ref, 53);
    const pastDate = addDays(start, 10);
    const hm = buildYearHeatmap(daily, [log(dayKey(pastDate))], ref);
    const filled = hm.weeks[1]!.days[3]!; // index 10 = semaine1 jour3
    const empty = hm.weeks[1]!.days[4]!; // voisin non loggé
    expect(filled.state).toBe('done');
    expect(filled.level).toBe(1);
    expect(empty.state).toBe('missed');
    expect(empty.level).toBe(0);
  });

  it('aujourd’hui n’est jamais marqué "future"', () => {
    const start = gridStart(ref, 53);
    const offset = Math.round((startOfDay(ref).getTime() - start.getTime()) / 86_400_000);
    const week = Math.floor(offset / 7);
    const day = offset % 7;
    const hm = buildYearHeatmap(daily, [], ref);
    expect(hm.weeks[week]!.days[day]!.state).not.toBe('future');
  });

  it('place une étiquette de mois en première colonne, rangs croissants', () => {
    const hm = buildYearHeatmap(daily, [], ref);
    expect(hm.months[0]!.week).toBe(0);
    const ranks = hm.months.map((m) => m.week);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(hm.months.length).toBeGreaterThanOrEqual(12);
    expect(hm.months.length).toBeLessThanOrEqual(14);
  });

  it('QUANTITY : le niveau d’intensité de la cellule suit le ratio value/target du jour', () => {
    const start = gridStart(ref, 53);
    const d1 = addDays(start, 10);
    const hm = buildYearHeatmap(water, [log(dayKey(d1), 5)], ref); // 5/2 = 250% -> niveau 4
    expect(hm.weeks[1]!.days[3]!.level).toBe(4);
  });
});

describe('cellIntensity', () => {
  it('BOOLEAN : 1 si complet, 0 sans log', () => {
    expect(cellIntensity(daily, log('2026-06-29'))).toBe(1);
    expect(cellIntensity(daily, undefined)).toBe(0);
  });

  it('QUANTITY : 0 sans log, ou avec une valeur sous l’objectif', () => {
    expect(cellIntensity(water, undefined)).toBe(0);
    expect(cellIntensity(water, log('2026-06-29', 1))).toBe(0); // 1 < target 2
  });

  it('QUANTITY : 4 paliers sur value/target une fois l’objectif atteint', () => {
    expect(cellIntensity(water, log('2026-06-29', 2))).toBe(1); // 100%
    expect(cellIntensity(water, log('2026-06-29', 2.5))).toBe(2); // 125%
    expect(cellIntensity(water, log('2026-06-29', 3))).toBe(3); // 150%
    expect(cellIntensity(water, log('2026-06-29', 4))).toBe(4); // 200%
  });
});

describe('buildMonthCalendar', () => {
  const noRatio = () => null;

  it('grille toujours paddée à 6 lignes de 7 jours', () => {
    const cal = buildMonthCalendar(new Date(2026, 5, 15), noRatio, ref);
    expect(cal.weeks).toHaveLength(6);
    cal.weeks.forEach((w) => expect(w.days).toHaveLength(7));
  });

  it('juin 2026 commence un lundi : la 1ère cellule est dans le mois, la dernière semaine hors-mois', () => {
    const cal = buildMonthCalendar(new Date(2026, 5, 15), noRatio, ref);
    expect(cal.weeks[0]!.days[0]!.inMonth).toBe(true); // 1er juin 2026
    expect(cal.weeks[5]!.days.every((d) => !d.inMonth)).toBe(true); // début juillet, en trop
  });

  it('un mois qui déborde vraiment sur 6 lignes calendaires garde du contenu sur les 2 bords', () => {
    // Août 2026 commence un samedi : la grille lun-dim déborde sur juillet ET septembre.
    const cal = buildMonthCalendar(new Date(2026, 7, 15), noRatio, ref);
    expect(cal.weeks).toHaveLength(6);
    expect(cal.weeks[0]!.days.some((d) => d.inMonth)).toBe(true);
    expect(cal.weeks[5]!.days.some((d) => d.inMonth)).toBe(true);
  });

  it('un jour de padding a toujours ratio: null, même si le callback renverrait une valeur', () => {
    const cal = buildMonthCalendar(new Date(2026, 5, 15), () => 100, ref);
    const padding = cal.weeks[5]!.days[0]!;
    expect(padding.inMonth).toBe(false);
    expect(padding.ratio).toBeNull();
  });

  it('un jour futur (dans le mois) a toujours ratio: null, sans appeler le callback', () => {
    // ref = 29 juin 2026 : le 30 juin est dans le mois affiché mais dans le futur.
    const cal = buildMonthCalendar(new Date(2026, 5, 15), () => 100, ref);
    const day30 = cal.weeks.flatMap((w) => w.days).find((d) => d.inMonth && d.date.getDate() === 30)!;
    expect(day30.ratio).toBeNull();
  });

  it('reporte la valeur du callback pour un jour du mois non-futur', () => {
    const cal = buildMonthCalendar(new Date(2026, 5, 15), (date) => (date.getDate() === 10 ? 42 : null), ref);
    const day10 = cal.weeks.flatMap((w) => w.days).find((d) => d.inMonth && d.date.getDate() === 10)!;
    expect(day10.ratio).toBe(42);
  });

  it('isToday vrai exactement sur la cellule d’aujourd’hui', () => {
    const cal = buildMonthCalendar(new Date(2026, 5, 15), noRatio, ref);
    const todays = cal.weeks.flatMap((w) => w.days).filter((d) => d.isToday);
    expect(todays).toHaveLength(1);
    expect(todays[0]!.date.getDate()).toBe(29);
  });

  it('un jour de padding qui coïncide avec aujourd’hui ne porte jamais isToday', () => {
    // Juillet 2026 commence un mercredi : son padding de tête inclut le 29 juin
    // (= `ref`/today) en tant que jour hors-mois.
    const cal = buildMonthCalendar(new Date(2026, 6, 15), noRatio, ref);
    const leadingPadding = cal.weeks[0]!.days[0]!;
    expect(leadingPadding.inMonth).toBe(false);
    expect(leadingPadding.date.getDate()).toBe(29);
    expect(leadingPadding.isToday).toBe(false);
  });

  it('monthLabel formaté en Titlecase', () => {
    const cal = buildMonthCalendar(new Date(2026, 5, 15), noRatio, ref);
    expect(cal.monthLabel).toBe('Juin 2026');
  });
});
