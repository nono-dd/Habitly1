// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { Habit } from '../../db/types.ts';
import { ActionButton } from './HabitRow.tsx';

afterEach(cleanup);

const habit: Habit = {
  id: 'h', name: 'Lire', icon: 'book', color: '#7C8BFF', frequency: { type: 'DAILY' }, tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z', archived: false, activeTimerStartedAt: null,
};
const bouton = (done: boolean) => <ActionButton habit={habit} done={done} onClick={vi.fn()} />;
const animee = () => screen.getByRole('button').querySelector('.animate-pop') !== null;

describe('ActionButton : l’animation dit « tu viens de le faire »', () => {
  it('ne joue pas à l’ouverture d’une liste déjà cochée', () => {
    render(bouton(true));
    expect(animee()).toBe(false);
  });

  it('joue quand la coche est posée, pas quand elle est retirée', () => {
    const { rerender } = render(bouton(false));
    rerender(bouton(true));
    expect(animee()).toBe(true);
    rerender(bouton(false));
    expect(animee()).toBe(false);
  });
});
