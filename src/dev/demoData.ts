import { addDays, addMonths, parseISO, set, startOfDay, subMinutes } from 'date-fns';
import { HABIT_TEMPLATES } from '../constants/habitTemplates.ts';
import type {
  Challenge,
  EarnedBadge,
  Goal,
  GoalReview,
  Habit,
  HabitLog,
  Measurement,
  Milestone,
} from '../db/types.ts';
import { buildBackup, type BackupFile } from '../lib/backup.ts';
import { evaluateBadges, GLOBAL_BADGES, HABIT_BADGES } from '../lib/badges.ts';
import { challengeRoom, currentMonth } from '../lib/challenges.ts';
import { dayKey } from '../lib/frequency.ts';
import { pauseOn } from '../lib/pauses.ts';
import {
  countCompleteDays,
  getCurrentStreak,
  isScheduledDay,
  missedExpectedDaysBeforeLastLog,
} from '../lib/streaks.ts';
import { currentTarget, isDayComplete } from '../lib/tracking.ts';

/**
 * Données de démonstration : six mois de vie d'une personne imaginaire, calés sur le
 * jour demandé. Passe par le format de sauvegarde, donc par les mêmes contrôles qu'un
 * vrai import. Le hasard est fixe : un même jour donne toujours les mêmes données.
 */

/** Tirage reproductible (mulberry32). */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Plan {
  template: string;
  /** Ancienneté, en jours. */
  age: number;
  /** Part des jours prévus réellement tenus. */
  rate: number;
  /** Tout est tenu depuis tant de jours : la série en cours. */
  streak?: number;
  /** Jours manqués, comptés depuis aujourd'hui : une série cassée. */
  missed?: number[];
  /** Avancement d'aujourd'hui. Sans lui, rien n'est encore fait. */
  today?: number;
  /** Jours non faits dont la raison est notée. */
  absences?: [back: number, note: string][];
  hour: number;
  /** Un jour prévu tous les tant de jours, aujourd'hui compris. */
  every?: number;
  /** Terminée depuis tant de jours. */
  endedSince?: number;
  over?: Partial<Habit>;
  notes?: string[];
}

const PLANS: Plan[] = [
  {
    template: 'lecture', age: 182, rate: 0.86, streak: 34, today: 24, hour: 21,
    over: { reminderTime: '21:00' },
    notes: [
      'Deux chapitres d’un coup, impossible de poser le livre.',
      'Lu dans le train.',
      'Fatigué, mais les 20 pages y sont.',
      'Fini le roman. Je commence un essai demain.',
    ],
  },
  { template: 'eau', age: 182, rate: 0.72, streak: 5, today: 1.25, hour: 18 },
  {
    template: 'meditation', age: 150, rate: 0.8, streak: 11, hour: 7,
    over: { reminderTime: '07:30' },
    notes: ['Esprit agité au début, plus calme à la fin.', 'Dehors, sur le balcon.', 'La meilleure séance de la semaine.'],
  },
  { template: 'routine-matin', age: 96, rate: 0.83, streak: 8, today: 2, hour: 7, over: { reminderTime: '07:00' } },
  {
    template: 'course', age: 170, rate: 0.9, hour: 18,
    over: { frequency: { type: 'TIMES_PER_WEEK', times: 3 } },
    notes: ['Sous la pluie, mais content d’y être allé.', 'Nouveau parcours le long du canal.', 'Jambes lourdes.'],
  },
  { template: 'musique', age: 120, rate: 0.78, hour: 19, notes: ['Le refrain passe enfin sans erreur.'] },
  { template: 'sans-ecran', age: 88, rate: 0.7, missed: [1, 2, 3], hour: 22, absences: [[3, 'Film avec des amis, rentré tard.']] },
  { template: 'proches', age: 140, rate: 0.85, hour: 17, notes: ['Une heure au téléphone, ça fait du bien.'] },
  { template: 'depenses', age: 110, rate: 0.88, hour: 20 },
  {
    template: 'rangement', age: 75, rate: 0.9, streak: 6, hour: 13, every: 3,
    over: { name: 'Arroser les plantes', icon: 'droplet', tracking: { type: 'BOOLEAN' }, reminderTime: '13:00' },
  },
  {
    template: 'inbox-zero', age: 130, rate: 0.9, hour: 10,
    over: {
      name: 'Grand ménage', icon: 'home', category: 'Maison', tracking: { type: 'BOOLEAN' },
      frequency: { type: 'TIMES_PER_MONTH', times: 2 },
    },
  },
  {
    template: 'vitamines', age: 70, rate: 0.93, hour: 8, endedSince: 12,
    over: { name: 'Cure de vitamine D' },
  },
  { template: 'douche-froide', age: 175, rate: 0.55, hour: 8, over: { archived: true } },
];

/** Jours de course : le rythme « 3 fois par semaine » laisse libre, une vie réelle beaucoup moins. */
const RUN_DAYS = [2, 4, 0];
/** Même chose pour « 2 fois par mois ». */
const MONTH_DAYS = [6, 20];

export function buildDemo(now: Date): BackupFile {
  const today = startOfDay(now);
  const ago = (days: number) => addDays(today, -days);
  const at = (day: Date, hour: number, minutes = 0): string => {
    const moment = set(day, { hours: hour, minutes });
    // Rien ne peut s'être passé plus tard que maintenant.
    return (moment > now ? subMinutes(now, 10) : moment).toISOString();
  };

  const habits: Habit[] = [];
  const habitLogs: HabitLog[] = [];

  PLANS.forEach((plan, index) => {
    const random = dice(index + 1);
    const { id: templateId, name, icon, color, frequency, category, tracking: usual } = HABIT_TEMPLATES.find(
      (t) => t.id === plan.template,
    )!;
    const tracking = plan.over?.tracking ?? usual;
    const habit: Habit = {
      id: `demo-${templateId}`,
      name,
      icon,
      color,
      frequency,
      tracking,
      category,
      createdAt: at(ago(plan.age), 9),
      archived: false,
      order: index,
      activeTimerStartedAt: null,
      ...(templateId === 'depenses' ? { pauses: [{ from: dayKey(ago(4)), until: dayKey(addDays(today, 9)) }] } : {}),
      ...(plan.every
        ? { frequency: { type: 'EVERY_N_DAYS', every: plan.every, from: dayKey(ago(plan.every * Math.floor(plan.age / plan.every))) } }
        : {}),
      ...(plan.endedSince ? { endDate: dayKey(ago(plan.endedSince)) } : {}),
      ...plan.over,
    };
    habits.push(habit);

    const target = currentTarget(tracking);
    let noteIndex = 0;
    const log = (day: Date, value: number, note?: string) => {
      const items = tracking.type === 'CHECKLIST' ? tracking.items.slice(0, value).map((i) => i.id) : undefined;
      habitLogs.push({
        id: `${habit.id}-${dayKey(day)}`,
        habitId: habit.id,
        date: dayKey(day),
        createdAt: at(day, plan.hour, Math.floor(random() * 50)),
        ...(tracking.type === 'BOOLEAN' ? {} : { value, target }),
        ...(items ? { checkedItems: items } : {}),
        ...(note ? { note } : {}),
      });
    };

    const lastDay = habit.archived ? 45 : 1;
    for (let back = plan.age; back >= lastDay; back--) {
      const day = ago(back);
      const planned =
        habit.frequency.type === 'TIMES_PER_WEEK'
          ? RUN_DAYS.includes(day.getDay())
          : habit.frequency.type === 'TIMES_PER_MONTH'
            ? MONTH_DAYS.includes(day.getDate())
            : isScheduledDay(day, habit);
      // Tirés avant tout choix : changer un réglage ne rebat pas les autres jours.
      const luck = random();
      const amount = random();
      const talk = random();
      if (!planned || pauseOn(habit, dayKey(day)) || plan.missed?.includes(back)) continue;

      const kept = back <= (plan.streak ?? 0) || luck < plan.rate;
      const note = kept && plan.notes && talk < 0.09 ? plan.notes[noteIndex++ % plan.notes.length] : undefined;
      if (tracking.type === 'BOOLEAN') {
        if (kept) log(day, 1, note);
      } else if (tracking.type === 'CHECKLIST') {
        log(day, kept ? target : Math.floor(amount * target));
      } else if (kept || amount > 0.4) {
        // Un jour raté est souvent un jour commencé.
        const raw = kept ? target * (1 + amount * 0.5) : target * (0.3 + amount * 0.5);
        log(day, target < 10 ? Math.round(raw * 4) / 4 : Math.round(raw), note);
      }
    }
    if (plan.today !== undefined) log(today, plan.today);
    plan.absences?.forEach(([back, note]) => {
      const day = dayKey(ago(back));
      const entry = habitLogs.find((l) => l.habitId === habit.id && l.date === day);
      if (entry) return;
      habitLogs.push({
        id: `${habit.id}-${day}`,
        habitId: habit.id,
        date: day,
        createdAt: at(ago(back), 21),
        value: 0,
        target: Math.max(1, target),
        note,
      });
    });
  });
  // Les badges se rejouent dans l'ordre des jours.
  habitLogs.sort((a, b) => a.habitId.localeCompare(b.habitId) || a.date.localeCompare(b.date));

  const logsOf = (habitId: string) => habitLogs.filter((l) => l.habitId === habitId);
  const habitById = (id: string) => habits.find((h) => h.id === id)!;

  return {
    ...buildBackup(
      habits,
      habitLogs,
      badges(habits, logsOf),
      ...goals(today, now, at),
      challenges(),
      { firstName: 'Alex', lastName: '' },
    ),
    exportedAt: now.toISOString(),
  };

  function challenges(): Challenge[] {
    const month = (shift: number) => currentMonth(addMonths(today, shift));
    const room = (id: string, m: string) => challengeRoom(habitById(id), logsOf(id), m, today);
    const now0 = room('demo-meditation', month(0));
    // Les cibles suivent l'historique : chaque état se voit, quel que soit le jour.
    return [
      { habitId: 'demo-meditation', month: month(0), targetDays: Math.max(1, now0.done + Math.ceil(now0.left / 2)) },
      { habitId: 'demo-course', month: month(1), targetDays: 12 },
      { habitId: 'demo-lecture', month: month(-1), targetDays: room('demo-lecture', month(-1)).done - 2 },
      { habitId: 'demo-eau', month: month(-2), targetDays: room('demo-eau', month(-2)).done + 3 },
    ].map((c, i) => ({
      ...c,
      id: `demo-defi-${i}`,
      createdAt: at(parseISO(c.month > month(0) ? dayKey(ago(1)) : `${c.month}-01`), 9),
    }));
  }
}

/** Rejoue l'historique jour après jour : chaque badge porte la date où il a été gagné. */
function badges(habits: Habit[], logsOf: (id: string) => HabitLog[]): EarnedBadge[] {
  const earned: EarnedBadge[] = [];
  for (const habit of habits) {
    const logs = logsOf(habit.id);
    const have = new Set<string>();
    logs.forEach((log, i) => {
      if (!isDayComplete(habit, log)) return;
      const past = logs.slice(0, i + 1);
      const ctx = {
        currentStreak: getCurrentStreak(habit, past, parseISO(log.date)),
        totalCompletions: countCompleteDays(habit, past),
        missedExpectedDays: missedExpectedDaysBeforeLastLog(habit, past),
        activeHabitsCount: 0,
      };
      for (const badgeType of evaluateBadges(HABIT_BADGES, ctx, have)) {
        have.add(badgeType);
        earned.push({ id: `${habit.id}-${badgeType}`, habitId: habit.id, badgeType, earnedAt: log.createdAt });
      }
    });
  }
  const third = [...habits].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[2]!;
  return [
    ...earned,
    ...GLOBAL_BADGES.map((b) => ({ id: `demo-${b.id}`, badgeType: b.id, earnedAt: third.createdAt })),
  ];
}

function goals(
  today: Date,
  now: Date,
  at: (day: Date, hour: number) => string,
): [Goal[], Milestone[], Measurement[], GoalReview[]] {
  const day = (shift: number) => dayKey(addDays(today, shift));

  const goal = (
    id: string,
    start: number,
    end: number,
    rest: Pick<Goal, 'title' | 'description' | 'category' | 'priority' | 'tracking'> & Partial<Goal>,
  ): Goal => ({
    status: 'active',
    ...rest,
    id: `demo-${id}`,
    startDate: day(start),
    targetDate: day(end),
    createdAt: at(addDays(today, start), 9),
  });

  const list: Goal[] = [
    goal('epargne', -150, 95, {
      title: 'Mettre 3 000 € de côté',
      description: 'Pour partir trois semaines au Japon.',
      category: 'Finances',
      priority: 'high',
      tracking: { type: 'QUANTITATIVE', unit: '€', startValue: 0, targetValue: 3000 },
    }),
    goal('semi', -70, 62, {
      title: 'Courir un semi-marathon',
      description: 'Le terminer sans marcher, peu importe le temps.',
      category: 'Sport',
      priority: 'high',
      tracking: { type: 'MILESTONES' },
    }),
    goal('meditation', -60, 30, {
      title: 'Méditer tous les jours pendant 3 mois',
      description: '',
      category: 'Esprit',
      priority: 'medium',
      tracking: { type: 'QUALITATIVE', habitId: 'demo-meditation' },
    }),
    goal('pages', -90, 75, {
      title: 'Lire 4 000 pages',
      description: '',
      category: 'Apprentissage',
      priority: 'medium',
      tracking: { type: 'QUANTITATIVE', unit: 'pages', startValue: 0, targetValue: 4000, habitId: 'demo-lecture', habitUnit: 'pages' },
    }),
    goal('ecran', -56, 34, {
      title: 'Moins de temps sur mon téléphone',
      description: '',
      category: 'Bien-être',
      priority: 'medium',
      tracking: { type: 'QUANTITATIVE', unit: 'h', startValue: 5, targetValue: 2 },
    }),
    goal('cv', -40, -6, {
      title: 'Refaire mon CV',
      description: '',
      category: 'Travail',
      priority: 'low',
      tracking: { type: 'MILESTONES' },
    }),
    goal('livres', -175, -12, {
      title: `Lire 12 livres en ${addDays(today, -12).getFullYear()}`,
      description: '',
      category: 'Apprentissage',
      priority: 'medium',
      status: 'completed',
      tracking: { type: 'QUANTITATIVE', unit: 'livres', startValue: 0, targetValue: 12 },
    }),
  ];

  const steps = (id: string, done: number, titles: string[]): Milestone[] =>
    titles.map((title, order) => ({
      id: `demo-${id}-etape-${order}`,
      goalId: `demo-${id}`,
      title,
      done: order < done,
      order,
    }));

  const readings = (id: string, rows: [shift: number, value: number, note?: string][]): Measurement[] =>
    rows.map(([shift, value, note], i) => ({
      id: `demo-${id}-releve-${i}`,
      goalId: `demo-${id}`,
      date: day(shift),
      createdAt: at(addDays(today, shift), 20),
      value,
      ...(note ? { note } : {}),
    }));

  const review = (id: string, shift: number, note: string, newTargetDate?: string): GoalReview => ({
    id: `demo-${id}-point-${-shift}`,
    goalId: `demo-${id}`,
    date: addDays(now, shift).toISOString(),
    note,
    ...(newTargetDate ? { newTargetDate } : {}),
  });

  return [
    list,
    [
      ...steps('semi', 3, ['Courir 5 km sans s’arrêter', 'Courir 10 km', 'Choisir la course et s’inscrire', 'Courir 15 km', 'Le jour J']),
      ...steps('cv', 2, ['Lister mes expériences', 'Choisir un modèle', 'Le faire relire']),
    ],
    [
      ...readings('epargne', [
        [-120, 320],
        [-92, 650],
        [-61, 1010, 'Vendu l’ancien vélo.'],
        [-33, 1390],
        [-3, 1880, 'Prime de fin d’année.'],
      ]),
      ...readings('ecran', [[-49, 4.75], [-38, 4.25], [-27, 4.5, 'Semaine de vacances.'], [-16, 3.5], [-5, 3]]),
      ...readings('livres', [[-150, 2], [-118, 4], [-85, 7], [-50, 9], [-14, 12, 'Le dernier était le plus long.']]),
    ],
    [
      review('semi', -20, 'Le genou va mieux. Je garde trois sorties courtes par semaine jusqu’au mois prochain.'),
      review('epargne', -33, 'Un peu en retard sur le plan : je recule la date plutôt que de me priver.', day(95)),
    ],
  ];
}
