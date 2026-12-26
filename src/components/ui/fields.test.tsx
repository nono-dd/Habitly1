// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { HABIT_TEMPLATES } from '../../constants/habitTemplates.ts';
import type { Habit } from '../../db/types.ts';
import { HabitPicker } from './HabitPicker.tsx';
import { NumberInput } from './NumberInput.tsx';

afterEach(cleanup);
const cliquer = (nom: string | RegExp) => act(async () => screen.getByRole('button', { name: nom }).click());

const habits = ['lecture', 'eau', 'course'].map((id, order) => {
  const { name, icon, color, frequency, tracking } = HABIT_TEMPLATES.find((t) => t.id === id)!;
  return { id, name, icon, color, frequency, tracking, order, createdAt: '', archived: false, activeTimerStartedAt: null };
}) satisfies Habit[];

function Choix({ none }: { none?: string }) {
  const [value, setValue] = useState('');
  return <HabitPicker id="choix" habits={habits} value={value} onChange={setValue} {...(none ? { none } : {})} />;
}

describe('HabitPicker', () => {
  it('ouvert d’emblée quand il faut choisir, puis replié sur le choix, qui garde le focus', async () => {
    render(<Choix />);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    await cliquer('Lecture');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Lecture.*Changer/ }));
    await cliquer(/Changer/);
    expect(screen.getByRole('button', { name: 'Lecture' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('facultatif : replié d’emblée, et « Aucune » permet de revenir en arrière', async () => {
    render(<Choix none="Aucune" />);
    await cliquer(/Aucune/);
    await cliquer('Course à pied');
    await cliquer(/Changer/);
    await cliquer('Aucune');
    expect(screen.getByRole('button').textContent).toBe('AucuneChoisir');
  });
});

describe('NumberInput', () => {
  it('l’unité et l’erreur sont lues avec le champ', () => {
    render(<NumberInput id="n" value="2" onChange={vi.fn()} unit="km" aria-describedby="n-erreur" />);
    expect(screen.getByRole('textbox').getAttribute('aria-describedby')).toBe('n-unite n-erreur');
    expect(document.getElementById('n-unite')!.textContent).toBe('km');
  });

  it('− et + écrivent la virgule, et s’arrêtent aux bornes', async () => {
    const onChange = vi.fn();
    render(<NumberInput id="n" value="1" onChange={onChange} steps={{ lower: null, higher: 1.5 }} />);
    expect(screen.getByRole('button', { name: 'Diminuer' })).toHaveProperty('disabled', true);
    await cliquer('Augmenter');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('1,5');
  });
});

describe('useFormCheck', () => {
  it('Entrée tapée deux fois n’enregistre qu’une fois', async () => {
    let finir = () => {};
    const save = vi.fn(() => new Promise<void>((ok) => (finir = ok)));
    function Formulaire() {
      const form = useFormCheck({});
      return <button onClick={() => void form.submit(save)}>Envoyer</button>;
    }
    render(<Formulaire />);
    await cliquer('Envoyer');
    await cliquer('Envoyer');
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => finir());
    await cliquer('Envoyer');
    expect(save).toHaveBeenCalledTimes(2);
  });
});
