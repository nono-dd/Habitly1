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
import { leave } from '../../hooks/useUnsavedGuard.ts';
import { LeaveDialog } from '../ui/LeaveDialog.tsx';
import { dayKey } from '../../lib/frequency.ts';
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

/** Ouvre (ou referme) la ligne d'une option. */
const ouvrir = (label: string) =>
  act(async () => screen.getByRole('button', { name: new RegExp(`^${label} `) }).click());
/** Ce qu'affiche la ligne, sans l'ouvrir. */
const valeur = (label: string) =>
  screen.getByRole('button', { name: new RegExp(`^${label}`) }).textContent!.slice(label.length).trim();

const champNom = () => screen.getByLabelText('Décris ton habitude');
const champDe = (id: string) => document.getElementById(id) as HTMLInputElement | null;
/** Le suivi réglé à l'écran : « 20 pages », « 10 min », « Fait / non fait ». */
function suivi(): string | null {
  const mode = screen.getByRole('group', { name: 'Mode de suivi' }).querySelector('[aria-pressed="true"]')?.textContent;
  if (mode === 'Durée') return `${champDe('habit-target')!.value} min`;
  return mode === 'Quantité' ? `${champDe('habit-target')!.value} ${champDe('habit-unit')!.value}` : (mode ?? null);
}
const unite = (value: string) => {
  const liste = (champDe('habit-unit-liste') ?? champDe('habit-unit')) as unknown as HTMLSelectElement;
  act(() => {
    liste.value = value;
    liste.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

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
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveProperty('textContent', 'Décris ton habitude, par exemple « Lire 20 pages chaque jour ».');
  });

  it('envoie un brouillon BOOLEAN/DAILY par défaut, nom nettoyé', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);

    setInput(champNom(), '  Lecture  ');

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
    setInput(champNom(), 'Course');

    // « Tous les jours » retiré : une semaine vide.
    await act(async () => screen.getByRole('button', { name: 'Tous les jours' }).click());
    expect(screen.queryByText('Choisis au moins un jour.')).toBeNull(); // pas avant l'envoi

    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Choisis au moins un jour.')).toBeTruthy();
  });

  it('QUANTITY sans unité bloque l’envoi ; complétée, elle passe', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(champNom(), 'Bricoler');

    await act(async () => screen.getByRole('button', { name: 'Quantité' }).click());
    unite('autre');
    expect(screen.queryByRole('alert')).toBeNull(); // rien à reprocher avant l'envoi
    await act(async () => {
      screen.getByText('Enregistrer').click();
    });
    expect(onSubmit).not.toHaveBeenCalled();
    // Le clic mène à ce qui manque, pas au nom déjà rempli.
    expect(document.activeElement).toBe(screen.getByLabelText('Ton unité'));

    setInput(screen.getByLabelText('Ton unité'), 'planches');
    setInput(screen.getByLabelText('Quantité'), '');
    await act(async () => screen.getByText('Enregistrer').click());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText('Quantité'));
    setInput(screen.getByLabelText('Quantité'), '2');
    await act(async () => {
      screen.getByText('Enregistrer').click();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    const draft = onSubmit.mock.calls[0]![0] as HabitDraft;
    expect(draft.tracking).toEqual({ type: 'QUANTITY', unit: 'planches', target: 2, inputMode: 'manual' });
  });
});

describe('HabitForm — l’objectif d’après le nom', () => {
  const champ = () => champNom();
  const cliquer = (nom: string) => act(async () => screen.getByRole('button', { name: nom }).click());
  function afficher(props: Partial<Parameters<typeof HabitForm>[0]> = {}) {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} {...props} />);
    return async () => {
      await cliquer('Enregistrer');
      return (onSubmit.mock.calls.at(-1)![0] as HabitDraft).tracking;
    };
  }

  it('l’eau se compte en litres, sans rien toucher', async () => {
    const creer = afficher();
    setInput(champ(), 'Boire de l’eau');
    expect(suivi()).toBe('2 L');
    expect(await creer()).toEqual({ type: 'QUANTITY', unit: 'L', target: 2, inputMode: 'manual' });
  });

  it('un geste pour changer la quantité, un autre pour changer d’unité', async () => {
    const creer = afficher();
    setInput(champ(), 'Boire de l’eau');
    setInput(screen.getByLabelText('Quantité'), '2,5');
    expect(suivi()).toBe('2,5 L');
    unite('verres');
    expect(suivi()).toBe('8 verres');
    setInput(screen.getByLabelText('Quantité'), '7');
    expect(await creer()).toMatchObject({ unit: 'verres', target: 7 });
  });

  it('« Fait / non fait » tient même si le nom dit autre chose', async () => {
    const creer = afficher();
    setInput(champ(), 'Boire de l’eau');
    await cliquer('Fait / non fait');
    setInput(champ(), 'Boire plus d’eau');
    expect(await creer()).toEqual({ type: 'BOOLEAN' });
  });

  it('dans le doute, propose sans imposer', async () => {
    const creer = afficher();
    setInput(champ(), 'Lire');
    expect(suivi()).toBe('Fait / non fait');
    await cliquer('Durée');
    expect(await creer()).toEqual({ type: 'QUANTITY', unit: 'min', target: 15, inputMode: 'timer' });
  });

  it('effort et repos : la cible est l’effort de toute la séance', async () => {
    const creer = afficher();
    setInput(champ(), 'Corde');
    await cliquer('Durée');
    await cliquer('Alterner effort et repos');
    expect(screen.getByText('Séance de 29 min, dont 25 min d’effort. Seul l’effort compte dans ton total.')).toBeTruthy();
    setInput(champDe('habit-effort')!, '');
    await act(async () => screen.getByText('Enregistrer').click());
    expect(screen.getByRole('alert').textContent).toMatch(/^Indique une durée d’effort/);
    setInput(champDe('habit-effort')!, '1,5');
    setInput(champDe('habit-repos')!, '0,5');
    setInput(champDe('habit-series')!, '3');
    // 4 min 30 d'effort : pas un nombre rond de minutes, donc compté en secondes.
    expect(await creer()).toEqual({ type: 'QUANTITY', unit: 's', target: 270, inputMode: 'timer', intervals: { work: 90, rest: 30 } });
  });

  it('en édition, la séance en intervalles se retrouve telle quelle, et peut redevenir simple', async () => {
    const tracking = { type: 'QUANTITY' as const, unit: 'min', target: 25, inputMode: 'timer' as const, intervals: { work: 300, rest: 60 } };
    const enregistrer = afficher({ habit: habit({ name: 'Corde', tracking }) });
    expect(champDe('habit-series')!.value).toBe('5');
    expect(await enregistrer()).toEqual(tracking);
    await cliquer('Revenir à une durée simple');
    expect(champDe('habit-target')!.value).toBe('25');
  });

  it('une unité rendue au nom n’est pas devinée à la place', async () => {
    afficher();
    setInput(champ(), 'Boire 3 L d’eau');
    expect(suivi()).toBe('3 L');
    await cliquer('Garder « 3 L » dans le nom');
    expect(suivi()).toBe('Fait / non fait');
  });

  it('les unités courantes restent proposées, quel que soit le nom', async () => {
    const creer = afficher();
    setInput(champ(), 'Bricoler');
    await cliquer('Quantité');
    unite('fois');
    expect(await creer()).toMatchObject({ unit: 'fois', target: 3 });
  });

  it('en édition, rien n’est deviné et l’unité d’origine se retrouve', async () => {
    const quantite = { type: 'QUANTITY' as const, unit: 'tasses', target: 4, inputMode: 'manual' as const };
    const enregistrer = afficher({ habit: habit({ name: 'Boire de l’eau', tracking: quantite }) });
    unite('L');
    unite('tasses');
    expect(await enregistrer()).toEqual(quantite);
    cleanup();
    afficher({ habit: habit({ name: 'Boire de l’eau' }) });
    expect(suivi()).toBe('Fait / non fait');
  });
});

describe('HabitForm — checklist', () => {
  it('bloque l’envoi tant qu’aucune étape n’a d’intitulé', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(champNom(), 'Séance de sport');

    await act(async () => {
      screen.getByText('Plutôt des étapes à cocher').click();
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
    setInput(champNom(), 'Séance de sport');

    await act(async () => {
      screen.getByText('Plutôt des étapes à cocher').click();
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
    setInput(champNom(), 'Routine');
    await act(async () => {
      screen.getByText('Plutôt des étapes à cocher').click();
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

describe('HabitForm — la phrase', () => {
  const champ = () => champNom();
  const cliquer = (el: HTMLElement) => act(async () => el.click());
  const jour = (nom: string) => screen.getByRole('button', { name: nom }).getAttribute('aria-pressed');

  function afficher(onSubmit = vi.fn()) {
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    return async () => {
      await cliquer(screen.getByText('Enregistrer'));
      return onSubmit.mock.calls.at(-1)![0] as HabitDraft;
    };
  }

  it('règle nom, objectif, jours et rappel, et le montre avant l’envoi', async () => {
    const creer = afficher();
    setInput(champ(), 'Lire 20 pages mardi et jeudi à 21h');

    expect(screen.getByTestId('habit-apercu').textContent).toBe('Lire');
    expect([suivi(), valeur('Rappel')]).toEqual(['20 pages', '21:00']);
    expect(jour('Mardi')).toBe('true');
    expect(jour('Lundi')).toBe('false');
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
    await cliquer(screen.getByText('Garder « 1984 pages » dans le nom'));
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
    expect(screen.getByLabelText(/^Jours par semaine/)).toHaveProperty('value', '3');
    expect(screen.queryByRole('button', { name: 'Mardi' })).toBeNull();

    await cliquer(screen.getByRole('button', { name: 'Augmenter' }));
    expect(await creer()).toMatchObject({ name: 'Courir', frequency: { type: 'TIMES_PER_WEEK', times: 4 } });
  });

  it('un nombre de jours par semaine se choisit aussi sans l’écrire', async () => {
    const creer = afficher();
    setInput(champ(), 'Courir');
    await cliquer(screen.getByText('Plutôt un nombre de jours par semaine'));
    expect((await creer()).frequency).toEqual({ type: 'TIMES_PER_WEEK', times: 3 });
  });

  it('un nombre de jours impossible mène à son champ ; sept par semaine, c’est tous les jours', async () => {
    const onSubmit = vi.fn();
    const creer = afficher(onSubmit);
    setInput(champ(), 'Courir 3 fois par semaine');
    setInput(screen.getByLabelText(/^Jours par semaine/), '8');
    await cliquer(screen.getByText('Enregistrer'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Indique un nombre de jours entre 1 et 7.');
    expect(document.activeElement?.id).toBe('habit-fois');
    setInput(screen.getByLabelText(/^Jours par semaine/), '7');
    expect((await creer()).frequency).toEqual({ type: 'DAILY' });
  });

  it('« tous les 3 jours » s’écrit, et se règle avec sa première date', async () => {
    const creer = afficher();
    setInput(champ(), 'Arroser les plantes tous les 3 jours');
    expect(champDe('habit-intervalle')!.value).toBe('3');
    await cliquer(screen.getByRole('button', { name: 'Augmenter' }));
    expect(await creer()).toMatchObject({
      name: 'Arroser les plantes',
      frequency: { type: 'EVERY_N_DAYS', every: 4, from: dayKey(new Date()) },
    });
  });

  it('un intervalle impossible mène à son champ', async () => {
    const onSubmit = vi.fn();
    afficher(onSubmit);
    setInput(champ(), 'Arroser');
    await cliquer(screen.getByText('Un autre rythme'));
    await cliquer(screen.getByText('Tous les X jours'));
    setInput(screen.getByLabelText('Tous les combien ?'), '1');
    await cliquer(screen.getByText('Enregistrer'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Indique un nombre de jours entre 2 et 90.')).toBeTruthy();
    expect(document.activeElement?.id).toBe('habit-intervalle');
  });

  it('une fin se pose et s’enlève ; passée, elle est refusée', async () => {
    const onSubmit = vi.fn();
    afficher(onSubmit);
    setInput(champ(), 'Courir 2 fois par mois');
    await ouvrir('Dernier jour');
    setInput(champDe('habit-fin')!, '2020-01-01');
    await cliquer(screen.getByText('Enregistrer'));
    expect(screen.getByText('Choisis aujourd’hui ou un jour à venir.')).toBeTruthy();
    setInput(champDe('habit-fin')!, '2099-06-30');
    expect(valeur('Dernier jour')).toMatch(/30 juin 2099$/);
    await cliquer(screen.getByText('Enregistrer'));
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      frequency: { type: 'TIMES_PER_MONTH', times: 2 }, endDate: '2099-06-30',
    });
  });

  it('en édition, « tous les 3 jours » garde son départ', async () => {
    const onSubmit = vi.fn();
    const third = { type: 'EVERY_N_DAYS' as const, every: 3, from: '2026-01-05' };
    render(<HabitForm habit={habit({ frequency: third })} onSubmit={onSubmit} onCancel={vi.fn()} />);
    await cliquer(screen.getByText('Enregistrer'));
    expect(onSubmit.mock.calls[0]![0].frequency).toEqual(third);
  });

  it('en édition, garde le nombre de fois', async () => {
    const onSubmit = vi.fn();
    const weekly = { type: 'TIMES_PER_WEEK' as const, times: 2 };
    render(<HabitForm habit={habit({ frequency: weekly })} onSubmit={onSubmit} onCancel={vi.fn()} />);
    expect(screen.getByLabelText(/^Jours par semaine/)).toHaveProperty('value', '2');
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
  const champ = () => champNom();
  const suggestions = () =>
    [...(screen.queryByRole('group', { name: 'Ou pars d’un exemple' })?.querySelectorAll('button') ?? [])]
      .map((b) => b.getAttribute('aria-label') ?? '')
      .filter(Boolean);

  it('un modèle remplit tout, son nom restant tel quel', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    await act(async () => screen.getByText(/^Voir les \d+ exemples$/).click());
    expect(suggestions()).toHaveLength(HABIT_TEMPLATES.length);

    // « Ranger 10 minutes » se lirait sinon « Ranger », 10 min.
    await act(async () => screen.getByText('Ranger 10 minutes').click());
    expect(suggestions()).toEqual([]);
    await act(async () => screen.getByText('Enregistrer').click());
    const modele = HABIT_TEMPLATES.find((t) => t.id === 'rangement')!;
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      name: modele.name, icon: modele.icon, color: modele.color,
      frequency: modele.frequency, tracking: modele.tracking, category: modele.category,
    });
  });

  it('les idées laissent la place aux réglages dès la première lettre', () => {
    render(<HabitForm onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(suggestions().length).toBeGreaterThan(3);
    expect(screen.queryByText('Quels jours ?')).toBeNull();
    setInput(champ(), 'D');
    expect(suggestions()).toEqual([]);
    expect(screen.getByText('Quels jours ?')).toBeTruthy();
  });

  it('une habitude déjà créée, même archivée, n’est plus proposée', () => {
    etat.habits = [habit({ name: '  méditation ', archived: true })];
    render(<HabitForm onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(suggestions()).toContain('Lecture');
    expect(suggestions()).not.toContain('Méditation');
  });

  it('effacer le champ oublie le modèle', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    await act(async () => screen.getByText('Lecture').click());
    setInput(champ(), '');
    setInput(champ(), 'Danser');
    await act(async () => screen.getByText('Enregistrer').click());
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ name: 'Danser', tracking: { type: 'BOOLEAN' }, category: undefined });
  });
});

describe('HabitForm — édition', () => {
  it('le nom reste un nom : aucun réglage ne change en le modifiant', async () => {
    const onSubmit = vi.fn();
    render(<HabitForm habit={habit()} onSubmit={onSubmit} onCancel={vi.fn()} />);
    setInput(screen.getByLabelText('Nom de l’habitude'), 'Méditer 10 min le lundi');
    expect(screen.queryByRole('group', { name: 'Ou pars d’un exemple' })).toBeNull();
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

  it('préremplit le nom, sans action d’archive ni de suppression (elles sont dans la fiche)', () => {
    render(<HabitForm habit={habit()} onSubmit={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByDisplayValue('Méditation')).toBeTruthy();
    expect(screen.queryByText(/Archiver|Supprimer/)).toBeNull();
  });
});

describe('HabitForm — quitter sans enregistrer', () => {
  /** Quitte comme le fait l'app ; rend `true` si l'on a demandé avant. */
  async function demande() {
    act(() => leave(() => {}));
    const demandee = screen.queryByRole('alertdialog') !== null;
    if (demandee) await act(async () => screen.getByRole('button', { name: 'Rester' }).click());
    return demandee;
  }
  const afficher = (props: Partial<Parameters<typeof HabitForm>[0]> = {}) =>
    render(<><HabitForm onSubmit={vi.fn()} onCancel={vi.fn()} {...props} /><LeaveDialog /></>);
  const cliquer = (nom: string) => act(async () => screen.getByRole('button', { name: nom }).click());

  it('création : rien d’écrit, rien demandé ; un nom tapé, on demande', async () => {
    afficher();
    expect(await demande()).toBe(false);
    const champ = champNom();
    setInput(champ, 'Lire');
    expect(await demande()).toBe(true);
    setInput(champ, '');
    expect(await demande()).toBe(false);
  });

  it('un modèle seulement choisi n’est pas une saisie', async () => {
    afficher({ template: HABIT_TEMPLATES.find((t) => t.id === 'routine-matin')! });
    expect(await demande()).toBe(false);
  });

  it('édition : ouvrir ne change rien, remettre la valeur d’origine non plus', async () => {
    afficher({ habit: habit({ frequency: { type: 'SPECIFIC_DAYS', days: [1, 3] }, category: 'Santé' }) });
    expect(await demande()).toBe(false);
    await cliquer('Lundi');
    expect(await demande()).toBe(true);
    await cliquer('Lundi');
    expect(await demande()).toBe(false);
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
