// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import type { Habit } from '../../db/types.ts';
import type { HabitDraft } from '../../hooks/useHabits.ts';

/**
 * Formulaire de création/édition d'habitude — le chemin où une mauvaise
 * validation crée silencieusement une habitude cassée (QUANTITY sans unité,
 * SPECIFIC_DAYS sans aucun jour) ou perd la saisie en édition. Pas de Dexie ici
 * (seul `useAllHabits`, pour les chips de catégorie) : le composant est
 * quasiment pur, testé tel quel.
 */

vi.mock('../../hooks/useHabits.ts', () => ({ useAllHabits: () => [] }));
vi.mock('../../hooks/useReminders.ts', () => ({ requestReminderPermission: vi.fn(async () => true) }));

import { HabitForm } from './HabitForm.tsx';
import { HABIT_TEMPLATES } from '../../constants/habitTemplates.ts';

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

afterEach(cleanup);

describe('HabitForm — création', () => {
  it('bloque l’envoi et affiche l’erreur tant que le nom est vide', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveProperty('textContent', 'Donne un nom à ton habitude.');
  });

  it('envoie un brouillon BOOLEAN/DAILY par défaut, nom nettoyé', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    setInput(screen.getByPlaceholderText('ex. Méditation du matin'), '  Lecture  ');

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const draft = onSubmit.mock.calls[0]![0] as HabitDraft;
    expect(draft.name).toBe('Lecture'); // espaces coupés
    expect(draft.frequency).toEqual({ type: 'DAILY' });
    expect(draft.tracking).toEqual({ type: 'BOOLEAN' });
  });

  it('bloque l’envoi en SPECIFIC_DAYS si aucun jour n’est sélectionné', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(screen.getByPlaceholderText('ex. Méditation du matin'), 'Course');

    await act(async () => {
      screen.getByText('Jours précis').click();
    });
    // Par défaut lun/mer/ven sont actifs (cf. HabitForm) : les décocher un par un.
    for (const label of ['L', 'M', 'V']) {
      const buttons = screen.getAllByText(label);
      const dayButton = buttons.find((b) => b.getAttribute('aria-pressed') === 'true');
      await act(async () => {
        dayButton?.click();
      });
    }

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Sélectionne au moins un jour.')).toBeTruthy();
  });

  it('QUANTITY sans unité bloque l’envoi ; complétée, elle passe', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(screen.getByPlaceholderText('ex. Méditation du matin'), 'Hydratation');

    await act(async () => {
      screen.getByText('Valeur chiffrée').click();
    });
    await act(async () => {
      screen.getByText('Enregistrer').click();
    });
    expect(onSubmit).not.toHaveBeenCalled();

    setInput(screen.getByPlaceholderText('ex. L, km, pages'), 'L');
    setInput(screen.getByPlaceholderText('2'), '2');
    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const draft = onSubmit.mock.calls[0]![0] as HabitDraft;
    expect(draft.tracking).toEqual({ type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' });
  });
});

describe('HabitForm — checklist', () => {
  it('bloque l’envoi tant qu’aucune étape n’a d’intitulé', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(screen.getByPlaceholderText('ex. Méditation du matin'), 'Séance de sport');

    await act(async () => {
      screen.getByText('Étapes').click();
    });
    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Donne un intitulé à au moins une étape.')).toBeTruthy();
  });

  it('envoie les étapes renseignées, en écartant les lignes laissées vides', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(screen.getByPlaceholderText('ex. Méditation du matin'), 'Séance de sport');

    await act(async () => {
      screen.getByText('Étapes').click();
    });
    // Deux champs par défaut : on n'en remplit qu'un, le second doit disparaître
    // plutôt que devenir une étape sans intitulé, impossible à cocher.
    setInput(screen.getByLabelText('Étape 1'), '  Échauffement  ');

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    const draft = onSubmit.mock.calls[0]![0] as HabitDraft;
    expect(draft.tracking.type).toBe('CHECKLIST');
    if (draft.tracking.type === 'CHECKLIST') {
      expect(draft.tracking.items).toHaveLength(1);
      expect(draft.tracking.items[0]!.label).toBe('Échauffement'); // espaces coupés
      expect(draft.tracking.items[0]!.id).toBeTruthy();
    }
  });

  it('« Ajouter une étape » puis suppression : le dernier champ reste protégé', async () => {
    render(<HabitForm onSubmit={vi.fn()} onCancel={vi.fn()} />);
    await act(async () => {
      screen.getByText('Étapes').click();
    });

    await act(async () => {
      screen.getByText('Ajouter une étape').click();
    });
    expect(screen.getByLabelText('Étape 3')).toBeTruthy();

    for (const n of [3, 2]) {
      await act(async () => {
        screen.getByLabelText(`Retirer l’étape ${n}`).click();
      });
    }
    // Une checklist sans aucune ligne n'offrirait plus de quoi en ressaisir une.
    expect(screen.getByLabelText('Retirer l’étape 1')).toHaveProperty('disabled', true);
  });

  it('à l’édition, les ids des étapes existantes sont CONSERVÉS', async () => {
    // Les check-ins passés mémorisent ces ids (cf. `HabitLog.checkedItems`) :
    // en regénérer effacerait l'historique de ce qui a été coché.
    const existante = habit({
      tracking: {
        type: 'CHECKLIST',
        items: [
          { id: 'garde-moi', label: 'Échauffement' },
          { id: 'moi-aussi', label: 'Cardio' },
        ],
      },
    });
    const onSubmit = vi.fn();
    render(<HabitForm habit={existante} onSubmit={onSubmit} onCancel={vi.fn()} />);

    setInput(screen.getByLabelText('Étape 2'), 'Cardio intense');
    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    const draft = onSubmit.mock.calls[0]![0] as HabitDraft;
    if (draft.tracking.type === 'CHECKLIST') {
      expect(draft.tracking.items.map((i) => i.id)).toEqual(['garde-moi', 'moi-aussi']);
      expect(draft.tracking.items[1]!.label).toBe('Cardio intense');
    }
  });
});

describe('HabitForm — création depuis un modèle', () => {
  it('préremplit tout le brouillon, enregistrable sans une seule saisie', async () => {
    // « Instrument de musique » : jours précis ET chrono — le seul modèle qui
    // exerce tout ce qu'il y a à reporter d'un coup (jours cochés, unité,
    // objectif, mode de saisie). Un modèle quotidien laisserait le report des
    // jours non testé, puisque `days` a déjà une valeur par défaut.
    const modele = HABIT_TEMPLATES.find((t) => t.id === 'musique')!;
    expect(modele.frequency.type).toBe('SPECIFIC_DAYS'); // garde-fou si le catalogue change
    const onSubmit = vi.fn();
    render(<HabitForm template={modele} onSubmit={onSubmit} onCancel={vi.fn()} />);

    expect(screen.getByDisplayValue(modele.name)).toBeTruthy();

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const draft = onSubmit.mock.calls[0]![0] as HabitDraft;
    expect(draft.name).toBe(modele.name);
    expect(draft.icon).toBe(modele.icon);
    expect(draft.color).toBe(modele.color);
    expect(draft.frequency).toEqual(modele.frequency);
    expect(draft.tracking).toEqual(modele.tracking);
    expect(draft.category).toBe(modele.category);
    // Aucun modèle ne préremplit de rappel (cf. constants/habitTemplates).
    expect(draft.reminderTime).toBeUndefined();
  });

  it('le modèle n’est qu’un point de départ : la saisie le remplace', async () => {
    const modele = HABIT_TEMPLATES.find((t) => t.id === 'lecture')!;
    const onSubmit = vi.fn();
    render(<HabitForm template={modele} onSubmit={onSubmit} onCancel={vi.fn()} />);

    setInput(screen.getByDisplayValue(modele.name), 'Lecture du soir');

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    const draft = onSubmit.mock.calls[0]![0] as HabitDraft;
    expect(draft.name).toBe('Lecture du soir');
    expect(draft.tracking).toEqual(modele.tracking); // le reste du modèle survit
  });

  it('en édition, l’habitude prime sur un modèle éventuel', async () => {
    // Garde-fou : les deux props ne devraient jamais coexister, mais si cela
    // arrivait, écraser une habitude en cours d'édition serait une perte de données.
    const modele = HABIT_TEMPLATES.find((t) => t.id === 'lecture')!;
    render(
      <HabitForm habit={habit()} template={modele} onSubmit={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(screen.getByDisplayValue('Méditation')).toBeTruthy();
    expect(screen.queryByDisplayValue(modele.name)).toBeNull();
  });
});

describe('HabitForm — édition', () => {
  it('préremplit le nom et propose archiver/supprimer', async () => {
    const onArchive = vi.fn();
    render(
      <HabitForm habit={habit()} onSubmit={vi.fn()} onArchive={onArchive} onDelete={vi.fn()} onCancel={vi.fn()} />,
    );

    expect(screen.getByDisplayValue('Méditation')).toBeTruthy();

    await act(async () => {
      screen.getByText('Archiver l’habitude').click();
    });
    expect(screen.getByRole('alertdialog')).toBeTruthy();

    await act(async () => {
      screen.getByText('Archiver').click(); // bouton de confirmation, distinct du titre
    });
    expect(onArchive).toHaveBeenCalledTimes(1);
  });
});

/** Simule une frappe complète (React contrôle la valeur via `onChange`). */
function setInput(el: HTMLElement, value: string) {
  const input = el as HTMLInputElement;
  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    nativeSetter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
