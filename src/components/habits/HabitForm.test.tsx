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

const etat = vi.hoisted(() => ({
  habits: [] as unknown[],
  requestReminderPermission: vi.fn(async () => true),
}));
vi.mock('../../hooks/useHabits.ts', () => ({ useAllHabits: () => etat.habits }));
vi.mock('../../hooks/useReminders.ts', () => ({
  requestReminderPermission: etat.requestReminderPermission,
}));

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

afterEach(() => {
  cleanup();
  etat.habits = [];
  etat.requestReminderPermission.mockClear();
});

describe('HabitForm — création', () => {
  it('bloque l’envoi et affiche l’erreur tant que le nom est vide', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    await act(async () => {
      screen.getByText('Créer l’habitude').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveProperty('textContent', 'Donne un nom à ton habitude.');
  });

  it('envoie un brouillon BOOLEAN/DAILY par défaut, nom nettoyé', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    setInput(screen.getByPlaceholderText('ex. Lire 20 pages à 21h'), '  Lecture  ');

    await act(async () => {
      screen.getByText('Créer l’habitude').click();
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
    setInput(screen.getByPlaceholderText('ex. Lire 20 pages à 21h'), 'Course');

    // « Au choix » part d'une semaine vide : deux jours, deux gestes.
    await act(async () => {
      screen.getByText('Au choix').click();
    });
    expect(screen.queryByText('Choisis au moins un jour.')).toBeNull(); // pas avant l'envoi

    await act(async () => {
      screen.getByText('Créer l’habitude').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Choisis au moins un jour.')).toBeTruthy();
  });

  it('QUANTITY sans unité bloque l’envoi ; complétée, elle passe', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(screen.getByPlaceholderText('ex. Lire 20 pages à 21h'), 'Hydratation');

    await act(async () => {
      screen.getByText('Une quantité').click();
    });
    expect(screen.queryByRole('alert')).toBeNull(); // rien à reprocher avant l'envoi
    await act(async () => {
      screen.getByText('Créer l’habitude').click();
    });
    expect(onSubmit).not.toHaveBeenCalled();
    // Le clic mène à ce qui manque, pas au nom déjà rempli.
    expect(document.activeElement).toBe(screen.getByLabelText('Par jour'));

    setInput(screen.getByLabelText('Par jour'), '2');
    setInput(screen.getByLabelText('De quoi ?'), 'L');
    await act(async () => {
      screen.getByText('Créer l’habitude').click();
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
    setInput(screen.getByPlaceholderText('ex. Lire 20 pages à 21h'), 'Séance de sport');

    await act(async () => {
      screen.getByText('Des étapes').click();
    });
    await act(async () => {
      screen.getByText('Créer l’habitude').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Donne un intitulé à au moins une étape.')).toBeTruthy();
  });

  it('envoie les étapes renseignées, en écartant les lignes laissées vides', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(screen.getByPlaceholderText('ex. Lire 20 pages à 21h'), 'Séance de sport');

    await act(async () => {
      screen.getByText('Des étapes').click();
    });
    // Deux champs par défaut : on n'en remplit qu'un, le second doit disparaître
    // plutôt que devenir une étape sans intitulé, impossible à cocher.
    setInput(screen.getByLabelText('Étape 1'), '  Échauffement  ');

    await act(async () => {
      screen.getByText('Créer l’habitude').click();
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
      screen.getByText('Des étapes').click();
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
      screen.getByText('Créer l’habitude').click();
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
      screen.getByText('Créer l’habitude').click();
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

describe('HabitForm — la phrase', () => {
  const champ = () => screen.getByLabelText('Que veux-tu faire ?');
  const cliquer = (el: HTMLElement) => act(async () => el.click());
  const jour = (nom: string) => screen.getByRole('button', { name: nom }).getAttribute('aria-pressed');

  function afficher(onSubmit = vi.fn()) {
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    return async () => {
      await cliquer(screen.getByText('Créer l’habitude'));
      return onSubmit.mock.calls.at(-1)![0] as HabitDraft;
    };
  }

  it('règle nom, objectif, jours et rappel, et le montre avant l’envoi', async () => {
    const creer = afficher();
    setInput(champ(), 'Lire 20 pages mardi et jeudi à 21h');

    expect(jour('Mardi')).toBe('true');
    expect(jour('Lundi')).toBe('false');
    expect(screen.getByLabelText('Par jour')).toHaveProperty('value', '20');
    expect(screen.getByTestId('habit-resume').textContent).toBe('Mar · Jeu, 20 pages, rappel à 21:00');
    expect(etat.requestReminderPermission).not.toHaveBeenCalled(); // pas pendant la frappe

    expect(await creer()).toMatchObject({
      name: 'Lire',
      icon: 'book',
      frequency: { type: 'SPECIFIC_DAYS', days: [2, 4] },
      tracking: { type: 'QUANTITY', unit: 'pages', target: 20, inputMode: 'manual' },
      reminderTime: '21:00',
    });
    expect(etat.requestReminderPermission).toHaveBeenCalledTimes(1);
  });

  it('une durée devient un chronomètre', async () => {
    const creer = afficher();
    setInput(champ(), 'Méditer 10 min');
    expect((await creer()).tracking).toEqual({
      type: 'QUANTITY', unit: 'min', target: 10, inputMode: 'timer',
    });
  });

  it('un mot mal compris se rend au nom d’un clic', async () => {
    const creer = afficher();
    setInput(champ(), 'Lire 1984 pages');
    await cliquer(screen.getByLabelText('Ne pas interpréter « 1984 pages »'));
    expect(await creer()).toMatchObject({ name: 'Lire 1984 pages', tracking: { type: 'BOOLEAN' } });
  });

  it('un réglage fait à la main tient, jusqu’à ce qu’on en écrive un nouveau', async () => {
    const creer = afficher();
    setInput(champ(), 'Courir le lundi');
    await cliquer(screen.getByRole('button', { name: 'Mercredi' }));
    setInput(champ(), 'Courir le lundi au parc');
    expect(jour('Mercredi')).toBe('true');

    setInput(champ(), 'Courir au parc en semaine');
    expect((await creer()).frequency).toEqual({ type: 'SPECIFIC_DAYS', days: [1, 2, 3, 4, 5] });
  });

  it('prévient quand le rythme écrit n’existe pas dans l’app', () => {
    afficher();
    setInput(champ(), 'Courir 20 km par semaine');
    expect(screen.getByText(/ne sait pas encore suivre « 20 km par semaine »/)).toBeTruthy();
  });

  it('« 3 fois par semaine » s’écrit, puis se corrige d’un geste', async () => {
    const creer = afficher();
    setInput(champ(), 'Courir 3 fois par semaine');
    expect(jour('3 fois par semaine')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Mardi' })).toBeNull();
    expect(screen.getByTestId('habit-resume').textContent).toBe('3 fois par semaine');

    await cliquer(screen.getByRole('button', { name: '4 fois par semaine' }));
    expect(await creer()).toMatchObject({ name: 'Courir', frequency: { type: 'TIMES_PER_WEEK', times: 4 } });
  });

  it('« Fois par semaine » se choisit aussi sans l’écrire', async () => {
    const creer = afficher();
    setInput(champ(), 'Courir');
    await cliquer(screen.getByText('Fois par semaine'));
    expect((await creer()).frequency).toEqual({ type: 'TIMES_PER_WEEK', times: 3 });
  });

  it('en édition, garde le nombre de fois', async () => {
    const onSubmit = vi.fn();
    const weekly = { type: 'TIMES_PER_WEEK' as const, times: 2 };
    render(<HabitForm habit={habit({ frequency: weekly })} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(jour('2 fois par semaine')).toBe('true');
    await cliquer(screen.getByText('Enregistrer'));
    expect(onSubmit.mock.calls[0]![0].frequency).toEqual(weekly);
  });

  it('Entrée crée l’habitude, une seule fois même tapée deux fois', async () => {
    let finir = () => {};
    const onSubmit = vi.fn(() => new Promise<void>((ok) => (finir = ok)));
    afficher(onSubmit);
    setInput(champ(), 'Lire');
    const entree = () =>
      champ().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await act(async () => {
      entree();
      entree();
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => finir());
  });
});

describe('HabitForm — modèles suggérés', () => {
  const champ = () => screen.getByLabelText('Que veux-tu faire ?');
  const suggestions = () =>
    [...(screen.queryByRole('group', { name: 'Idées d’habitudes' })?.querySelectorAll('button') ?? [])]
      .map((b) => b.textContent);

  it('un modèle remplit tout, son nom restant tel quel', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    await act(async () => screen.getByText(/^Voir les \d+ idées$/).click());
    expect(suggestions()).toHaveLength(HABIT_TEMPLATES.length);

    // « Ranger 10 minutes » se lirait sinon « Ranger », 10 min.
    await act(async () => screen.getByText('Ranger 10 minutes').click());
    expect(suggestions()).toEqual([]);
    await act(async () => screen.getByText('Créer l’habitude').click());
    const modele = HABIT_TEMPLATES.find((t) => t.id === 'rangement')!;
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      name: modele.name, icon: modele.icon, color: modele.color,
      frequency: modele.frequency, tracking: modele.tracking, category: modele.category,
    });
  });

  it('la frappe filtre les idées, sans tenir compte des accents', () => {
    render(<HabitForm onSubmit={vi.fn()} onCancel={vi.fn()} />);
    setInput(champ(), 'medi');
    expect(suggestions()).toEqual(['Méditation']);
  });

  it('une habitude déjà créée, même archivée, n’est plus proposée', () => {
    etat.habits = [habit({ name: '  méditation ', archived: true })];
    render(<HabitForm onSubmit={vi.fn()} onCancel={vi.fn()} />);
    setInput(champ(), 'médi');
    expect(suggestions()).toEqual([]);
  });

  it('effacer le champ oublie le modèle', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    await act(async () => screen.getByText('Lecture').click());
    setInput(champ(), '');
    setInput(champ(), 'Danser');
    await act(async () => screen.getByText('Créer l’habitude').click());
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ name: 'Danser', tracking: { type: 'BOOLEAN' }, category: undefined });
  });
});

describe('HabitForm — édition', () => {
  it('le nom reste un nom : aucun réglage ne change en le modifiant', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm habit={habit()} onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(screen.getByLabelText('Nom'), 'Méditer 10 min le lundi');
    expect(screen.queryByRole('group', { name: 'Idées d’habitudes' })).toBeNull();
    await act(async () => {
      screen.getByText('Enregistrer').click();
    });
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      name: 'Méditer 10 min le lundi',
      color: '#7C8BFF', // teinte d'une ancienne palette, conservée
      frequency: { type: 'DAILY' },
      tracking: { type: 'BOOLEAN' },
    });
  });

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
