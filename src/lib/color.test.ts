import { describe, it, expect } from 'vitest';
import type { Habit } from '../db/types.ts';
import type { HeatCell } from './heatmap.ts';
import { tint, cellStyle, markedCellStyle, INTENSITY_ALPHA } from './color.ts';

describe('tint', () => {
  it('convertit un hex en rgba avec l’alpha par défaut', () => {
    expect(tint('#7C8BFF')).toBe('rgba(124, 139, 255, 0.14)');
  });

  it('accepte un alpha explicite', () => {
    expect(tint('#000000', 0.5)).toBe('rgba(0, 0, 0, 0.5)');
  });

  it('gère le blanc', () => {
    expect(tint('#FFFFFF', 1)).toBe('rgba(255, 255, 255, 1)');
  });
});

const habit: Habit = {
  id: 'h', name: 'H', icon: 'sun', color: '#7C8BFF',
  frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
};
const cell = (state: HeatCell['state'], level: HeatCell['level'] = 0): HeatCell => ({
  key: 'k',
  date: '2026-06-29',
  state,
  level,
});

describe('INTENSITY_ALPHA', () => {
  it('croît avec le niveau jusqu’à l’opacité pleine au niveau 4', () => {
    const values = ([0, 1, 2, 3, 4] as const).map((l) => INTENSITY_ALPHA[l]);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(INTENSITY_ALPHA[4]).toBe(1);
  });
});

describe('cellStyle', () => {
  it('donne à chaque état sa propre apparence, sans aplat de couleur hors « fait »', () => {
    const states = ['done', 'missed', 'frozen', 'paused', 'rest', 'todo', 'future'] as const;
    for (const big of [false, true]) {
      const styles = states.map((s) => cellStyle(habit, cell(s, s === 'done' ? 1 : 0), big));
      expect(new Set(styles.map((s) => JSON.stringify(s))).size).toBe(states.length);
      expect(styles.filter((s) => s.background.includes(habit.color))).toHaveLength(1);
    }
  });

  it('laisse vides les jours manqués et à venir, quelle que soit habit.color', () => {
    expect(cellStyle(habit, cell('missed'))).toEqual({ background: 'var(--color-surface-2)' });
    expect(cellStyle(habit, cell('future'))).toEqual({ background: 'transparent' });
  });

  it('peint un jour « fait / pas fait » en aplat plein', () => {
    expect(cellStyle(habit, cell('done', 1)).background).toBe(habit.color);
  });

  it('nuance un jour chiffré selon son intensité', () => {
    const chiffree: Habit = {
      ...habit,
      tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' },
    };
    expect(cellStyle(chiffree, cell('done', 1)).background).toBe(tint(habit.color, INTENSITY_ALPHA[1]));
    expect(cellStyle(chiffree, cell('done', 4)).background).toBe(tint(habit.color, INTENSITY_ALPHA[4]));
  });
});

describe('markedCellStyle', () => {
  it('ajoute une coche aux jours faits, et à eux seuls', () => {
    const fait = markedCellStyle(habit, cell('done', 1)).background;
    expect(fait).toContain('var(--mark-done)');
    expect(fait.endsWith(habit.color)).toBe(true);
    for (const s of ['missed', 'frozen', 'paused', 'rest', 'todo', 'future'] as const) {
      expect(markedCellStyle(habit, cell(s))).toEqual(cellStyle(habit, cell(s)));
    }
  });
});
