// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Habit } from '../../db/types.ts';

/**
 * Saisie rapide (quantité, chrono, note) — réutilisée par Accueil, Détail et la
 * section privée. `isToday` doit se calculer par rapport au jour de `useToday`,
 * jamais à l'horloge système directement : c'est lui qui décide d'afficher le
 * chrono ou le champ de rattrapage manuel, et le libellé « aujourd'hui ».
 *
 * Horloge système figée LOIN d'`AUJOURD_HUI` (cf. `beforeEach`) : un calcul qui
 * retomberait sur l'horloge système ne reconnaîtrait plus jamais `forDate` comme
 * « aujourd'hui », quelle que soit la date reçue.
 */
const AUJOURD_HUI = new Date(2026, 7, 12); // mercredi 12 août 2026
const HORLOGE_SYSTEME = new Date(2027, 2, 3); // mercredi 3 mars 2027

vi.mock('../../hooks/useToday.ts', () => ({ useToday: () => AUJOURD_HUI }));
vi.mock('../../lib/sound.ts', () => ({ armTimerSound: vi.fn(), playTimerDone: vi.fn() }));

import { LeaveDialog } from '../ui/LeaveDialog.tsx';
import { NoticeBar } from '../ui/NoticeBar.tsx';
import { finishTimer } from '../../hooks/useTimerAutoStop.ts';
import { QuickEntrySheet, type QuickEntrySheetActions } from './QuickEntrySheet.tsx';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Méditation',
  icon: 'sun',
  color: '#7C8BFF',
  frequency: { type: 'DAILY' },
  tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z',
  archived: false,
  activeTimerStartedAt: null,
  ...over,
});

function actions(): QuickEntrySheetActions {
  return {
    addQuantityValue: vi.fn(async () => {}),
    setQuantityValue: vi.fn(async () => {}),
    setNote: vi.fn(async () => {}),
    startTimer: vi.fn(async () => {}),
    pauseTimer: vi.fn(async () => {}),
    resumeTimer: vi.fn(async () => {}),
    stopTimer: vi.fn(async () => {}),
    cancelTimer: vi.fn(async () => {}),
    toggleChecklistItem: vi.fn(async () => {}),
  };
}

const NOTE = 'Note du jour (facultatif)';

function setInput(el: HTMLElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement : window.HTMLInputElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(HORLOGE_SYSTEME);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('QuickEntrySheet — BOOLEAN', () => {
  it('la note n’attend aucun bouton : fermer l’enregistre et le confirme', async () => {
    const a = actions();
    const fait = { id: 'l', habitId: 'h1', date: '2026-08-12', createdAt: '2026-08-12T08:00:00.000Z' };
    render(<><QuickEntrySheet habit={habit()} todayLog={fait} actions={a} onClose={vi.fn()} /><NoticeBar /></>);

    setInput(screen.getByLabelText(NOTE), '  Bien concentré  ');
    await act(async () => screen.getByLabelText('Fermer').click());

    expect(a.setNote).toHaveBeenCalledWith('Bien concentré');
    expect(screen.getByText('Note enregistrée.')).toBeTruthy();
  });

  it('propose la note même un jour non fait : c’est là qu’on a une raison à donner', () => {
    render(<QuickEntrySheet habit={habit()} todayLog={undefined} actions={actions()} onClose={vi.fn()} />);
    expect(screen.getByLabelText(NOTE)).toBeTruthy();
  });
});

describe('QuickEntrySheet — QUANTITY manuelle', () => {
  const quantityHabit = habit({ tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } });

  it.each([
    ['vide', '', 'Écris un nombre.'],
    ['un mot', 'abc', /^Indique un nombre plus grand que 0/],
    ['zéro', '0', /^Indique un nombre plus grand que 0/],
  ])('refuse %s, au clic et sous le champ', async (_nom, saisie, message) => {
    const a = actions();
    render(<QuickEntrySheet habit={quantityHabit} todayLog={undefined} actions={a} onClose={vi.fn()} />);
    setInput(screen.getByLabelText('Autre quantité'), saisie);
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => screen.getByText('Ajouter').click());
    expect(screen.getByRole('alert').textContent).toMatch(message);
    expect(a.addQuantityValue).not.toHaveBeenCalled();
  });

  it('un nombre tapé mais pas ajouté : on demande avant de le perdre', async () => {
    const onClose = vi.fn();
    render(<><QuickEntrySheet habit={quantityHabit} todayLog={undefined} actions={actions()} onClose={onClose} /><LeaveDialog /></>);
    setInput(screen.getByLabelText('Autre quantité'), '0,5');
    await act(async () => screen.getByLabelText('Fermer').click());
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => screen.getByText('Quitter').click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ajoute la valeur saisie et ferme', async () => {
    const a = actions();
    const onClose = vi.fn();
    render(<QuickEntrySheet habit={quantityHabit} todayLog={undefined} actions={a} onClose={onClose} />);

    setInput(screen.getByLabelText('Autre quantité'), '0.5');
    await act(async () => {
      screen.getByText('Ajouter').click();
    });

    expect(a.addQuantityValue).toHaveBeenCalledWith(0.5, undefined);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('QuickEntrySheet — corriger le total', () => {
  const quantityHabit = habit({ tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } });
  const todayLog = { id: 'l', habitId: 'h1', date: '2026-08-12', value: 5, createdAt: '2026-08-12T08:00:00.000Z' };

  it('remplace le total au lieu de s’y ajouter', async () => {
    // Le bug d'origine : 5 L saisis pour 0,5 ne pouvaient plus que grandir.
    const a = actions();
    render(<QuickEntrySheet habit={quantityHabit} todayLog={todayLog} actions={a} onClose={vi.fn()} />);

    await act(async () => {
      screen.getByText('Corriger le total').click();
    });
    setInput(screen.getByLabelText('Nouveau total'), '0,5');
    await act(async () => {
      screen.getByText('Corriger').click();
    });

    expect(a.setQuantityValue).toHaveBeenCalledWith(0.5, undefined);
    expect(a.addQuantityValue).not.toHaveBeenCalled();
  });

  it('accepte 0 (rien fait finalement), refuse un négatif', async () => {
    const a = actions();
    render(<QuickEntrySheet habit={quantityHabit} todayLog={todayLog} actions={a} onClose={vi.fn()} />);
    await act(async () => {
      screen.getByText('Corriger le total').click();
    });

    setInput(screen.getByLabelText('Nouveau total'), '-1');
    await act(async () => screen.getByText('Corriger').click());
    expect(screen.getByRole('alert').textContent).toMatch(/^Indique un nombre entre 0 et/);
    expect(a.setQuantityValue).not.toHaveBeenCalled();

    setInput(screen.getByLabelText('Nouveau total'), '0');
    await act(async () => {
      screen.getByText('Corriger').click();
    });
    expect(a.setQuantityValue).toHaveBeenCalledWith(0, undefined);
  });

  it('n’est pas proposé tant que rien n’est saisi', () => {
    render(<QuickEntrySheet habit={quantityHabit} todayLog={undefined} actions={actions()} onClose={vi.fn()} />);
    expect(screen.queryByText('Corriger le total')).toBeNull();
  });
});

describe('QuickEntrySheet — chrono', () => {
  const timerHabit = habit({ tracking: { type: 'QUANTITY', unit: 'min', target: 10, inputMode: 'timer' } });

  it('Démarrer puis Arrêter appellent les actions du chrono', async () => {
    const a = actions();
    render(<QuickEntrySheet habit={timerHabit} todayLog={undefined} actions={a} onClose={vi.fn()} />);

    await act(async () => {
      screen.getByText('Démarrer').click();
    });
    expect(a.startTimer).toHaveBeenCalledTimes(1);

    await act(async () => {
      screen.getByText('Arrêter').click();
    });
    expect(a.stopTimer).toHaveBeenCalledTimes(1);
  });

  it('Pause remplace Démarrer par Reprendre, et appelle `resumeTimer` (pas `startTimer`)', async () => {
    // La distinction est le cœur du sujet : repartir par `startTimer` remettrait
    // la banque à zéro, donc effacerait le temps déjà couru avant la pause.
    const a = actions();
    render(<QuickEntrySheet habit={timerHabit} todayLog={undefined} actions={a} onClose={vi.fn()} />);

    await act(async () => {
      screen.getByText('Démarrer').click();
    });
    await act(async () => {
      screen.getByText('Pause').click();
    });
    expect(a.pauseTimer).toHaveBeenCalledTimes(1);
    expect(screen.getByText('En pause')).toBeTruthy();

    await act(async () => {
      screen.getByText('Reprendre').click();
    });
    expect(a.resumeTimer).toHaveBeenCalledTimes(1);
    expect(a.startTimer).toHaveBeenCalledTimes(1); // toujours le seul démarrage initial
  });

  it('on peut arrêter EN PAUSE, sans avoir à reprendre d’abord', async () => {
    const a = actions();
    render(<QuickEntrySheet habit={timerHabit} todayLog={undefined} actions={a} onClose={vi.fn()} />);

    await act(async () => {
      screen.getByText('Démarrer').click();
    });
    await act(async () => {
      screen.getByText('Pause').click();
    });
    await act(async () => {
      screen.getByText('Arrêter').click();
    });
    expect(a.stopTimer).toHaveBeenCalledTimes(1);
  });

  it('un chrono déjà en pause en base rouvre sur « Reprendre »', async () => {
    // Le panneau est rouvert plus tard : l'état vient du prop, pas d'un état
    // local — sans quoi une pause ne survivrait pas à la fermeture du panneau.
    const enPause = habit({
      tracking: { type: 'QUANTITY', unit: 'min', target: 10, inputMode: 'timer' },
      activeTimerStartedAt: null,
      timerAccumulatedMs: 120_000,
    });
    render(<QuickEntrySheet habit={enPause} todayLog={undefined} actions={actions()} onClose={vi.fn()} />);

    expect(screen.getByText('Reprendre')).toBeTruthy();
    expect(screen.getByText('En pause')).toBeTruthy();
    expect(screen.queryByText('Démarrer')).toBeNull();
    // 2 min en banque doivent s'afficher, pas 00:00.
    expect(screen.getByRole('timer', { name: /02:00/ })).toBeTruthy();
  });
});

describe('QuickEntrySheet — arrêt automatique partagé', () => {
  it('un arrêt lancé ailleurs puis refusé ne passe pas pour une réussite', async () => {
    const lance = habit({
      tracking: { type: 'QUANTITY', unit: 'min', target: 1, inputMode: 'timer' },
      activeTimerStartedAt: new Date(Date.now() - 90_000).toISOString(),
    });
    let refuser!: (e: Error) => void;
    finishTimer('h1', () => new Promise<void>((_, reject) => { refuser = reject; })).catch(() => {});
    const a = actions();
    const onClose = vi.fn();
    render(<QuickEntrySheet habit={lance} todayLog={undefined} actions={a} onClose={onClose} />);
    expect(screen.getByText('Objectif atteint 🎉')).toBeTruthy();

    await act(async () => refuser(new Error('quota')));
    expect(a.stopTimer).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain('Temps non enregistré');
    expect(screen.queryByText('Objectif atteint 🎉')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('QuickEntrySheet — jour de référence (useToday, pas l’horloge système)', () => {
  const timerHabit = habit({ tracking: { type: 'QUANTITY', unit: 'min', target: 10, inputMode: 'timer' } });

  it('`forDate` = aujourd’hui (useToday) : chrono affiché, pas de champ manuel', () => {
    render(
      <QuickEntrySheet habit={timerHabit} todayLog={undefined} forDate={AUJOURD_HUI} actions={actions()} onClose={vi.fn()} />,
    );

    expect(screen.getByText('Démarrer')).toBeTruthy();
    expect(screen.queryByLabelText('Autre quantité')).toBeNull();
    expect(screen.getByText(/aujourd’hui/)).toBeTruthy();
  });

  it('`forDate` = un jour passé : champ de rattrapage manuel, pas de chrono', () => {
    const hier = new Date(2026, 7, 10); // lundi 10 août 2026, avant AUJOURD_HUI
    render(
      <QuickEntrySheet habit={timerHabit} todayLog={undefined} forDate={hier} actions={actions()} onClose={vi.fn()} />,
    );

    expect(screen.queryByText('Démarrer')).toBeNull();
    expect(screen.getByLabelText('Autre quantité')).toBeTruthy();
    expect(screen.queryByText(/aujourd’hui/)).toBeNull();
    expect(screen.getByText(/10 août/)).toBeTruthy();
  });
});

describe('QuickEntrySheet — la note survit à la fermeture', () => {
  const fait = { id: 'l', habitId: 'h1', date: '2026-08-12', createdAt: '2026-08-12T08:00:00.000Z', note: 'Avant' };
  const note = () => screen.getByLabelText(NOTE);
  const echap = () =>
    act(async () => {
      screen.getByRole('dialog').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });

  it.each([
    ['la croix', () => act(async () => screen.getByLabelText('Fermer').click())],
    ['Échap', echap],
    ['un toucher à côté', () => act(async () => screen.getByRole('dialog').parentElement!.click())],
  ])('fermée par %s, elle est enregistrée', async (_nom, fermer) => {
    const a = actions();
    const onClose = vi.fn();
    render(<QuickEntrySheet habit={habit()} todayLog={fait} actions={a} onClose={onClose} />);
    setInput(note(), ' Après ');
    await fermer();
    expect(a.setNote).toHaveBeenCalledExactlyOnceWith('Après');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('inchangée, rien n’est écrit', async () => {
    const a = actions();
    render(<QuickEntrySheet habit={habit()} todayLog={fait} actions={a} onClose={vi.fn()} />);
    await echap();
    expect(a.setNote).not.toHaveBeenCalled();
  });

  it('gardée aussi quand rien n’est encore saisi ce jour-là', async () => {
    const a = actions();
    const eau = habit({ tracking: { type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' } });
    render(<QuickEntrySheet habit={eau} todayLog={undefined} actions={a} onClose={vi.fn()} />);
    setInput(note(), 'Oubliée au bureau');
    await echap();
    expect(a.setNote).toHaveBeenCalledWith('Oubliée au bureau');
  });
});
