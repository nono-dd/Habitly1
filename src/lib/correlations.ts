import { startOfDay, subDays } from 'date-fns';
import type { Habit, HabitLog } from '../db/types.ts';
import { isOpenDay, firstCountedDay } from './streaks.ts';
import { isDayComplete } from './tracking.ts';
import { dayKey, quotaOf } from './frequency.ts';

/**
 * Corrélations entre habitudes (écran Stats) : « quand tu fais A, tu fais
 * aussi B ». Pur, calculé à la demande depuis les logs — jamais stocké, comme
 * les streaks (cf. CLAUDE.md).
 *
 * Mesure : coefficient phi (corrélation de Pearson sur deux binaires), calculé
 * sur les seuls jours où LES DEUX habitudes pouvaient être faites (tous, pour
 * « 3 fois par semaine » : ne garder que ses jours réussis fausserait le lien). Un phi positif =
 * les deux réussissent/échouent ensemble ; négatif = l'une chasse l'autre.
 */

/** Fenêtre par défaut : 90 jours — assez large pour un échantillon exploitable. */
export const CORRELATION_WINDOW_DAYS = 90;
/** En dessous de ce nombre de jours communs, le phi est du bruit. */
export const CORRELATION_MIN_SAMPLE = 10;
/** Seuil de pertinence : |phi| plus faible = pas digne d'être affiché. */
export const CORRELATION_MIN_PHI = 0.25;
/** Il faut plusieurs jours avec ET sans : « contre 100 % sinon » sur un seul jour ne dit rien. */
const MIN_DAYS_PER_SIDE = 3;

export interface HabitCorrelation {
  a: Habit;
  b: Habit;
  /** -1..1 — force et sens du lien. */
  phi: number;
  /** % de jours où B est complète quand A l'est (jours où les deux étaient dues). */
  pctWhenA: number;
  /** % de jours où B est complète quand A ne l'est PAS. */
  pctWhenNotA: number;
  /** Jours où les deux habitudes étaient dues (taille d'échantillon). */
  sample: number;
}

/**
 * Toutes les paires d'habitudes dont le lien est à la fois assez échantillonné
 * (`minSample`) et assez marqué (`minPhi`), triées du lien le plus fort au plus
 * faible. L'orientation A→B est choisie pour l'affichage : A est l'habitude au
 * meilleur taux de complétion de la paire (le « moteur » probable du duo).
 */
export function habitCorrelations(
  habits: Habit[],
  logsByHabit: Map<string, Map<string, HabitLog>>,
  ref: Date,
  days = CORRELATION_WINDOW_DAYS,
  minSample = CORRELATION_MIN_SAMPLE,
  minPhi = CORRELATION_MIN_PHI,
): HabitCorrelation[] {
  const today = startOfDay(ref);
  const results: HabitCorrelation[] = [];
  // Deux fois par mois, l'habitude manque presque tous les jours par construction.
  habits = habits.filter((h) => quotaOf(h.frequency)?.period !== 'month');

  for (let i = 0; i < habits.length; i++) {
    for (let j = i + 1; j < habits.length; j++) {
      let first = habits[i]!;
      let second = habits[j]!;

      // Un jour ne compte que si LES DEUX habitudes existaient déjà : sinon les
      // jours pré-création se liraient « double échec » et gonfleraient le phi.
      const firstA = firstCountedDay(first, logsByHabit.get(first.id)?.values());
      const firstB = firstCountedDay(second, logsByHabit.get(second.id)?.values());
      const countedFrom = firstA > firstB ? firstA : firstB;

      // n[first][second] : 11 = les deux complètes, 10 = first seule, etc.
      let n11 = 0;
      let n10 = 0;
      let n01 = 0;
      let n00 = 0;
      for (let d = 0; d < days; d++) {
        const day = subDays(today, d);
        const key = dayKey(day);
        if (key < countedFrom) break; // on recule dans le temps : tout le reste est antérieur
        if (!isOpenDay(day, first) || !isOpenDay(day, second)) continue;
        const firstDone = isDayComplete(first, logsByHabit.get(first.id)?.get(key));
        const secondDone = isDayComplete(second, logsByHabit.get(second.id)?.get(key));
        if (firstDone && secondDone) n11++;
        else if (firstDone) n10++;
        else if (secondDone) n01++;
        else n00++;
      }

      const sample = n11 + n10 + n01 + n00;
      if (sample < minSample) continue;

      const denom = Math.sqrt((n11 + n10) * (n01 + n00) * (n11 + n01) * (n10 + n00));
      // Dénominateur nul = une des deux habitudes est constante (toujours faite
      // ou jamais) : aucune variation à corréler.
      if (denom === 0) continue;
      const phi = (n11 * n00 - n10 * n01) / denom;
      if (Math.abs(phi) < minPhi) continue;
      if (Math.min(n11 + n10, n01 + n00, n11 + n01, n10 + n00) < MIN_DAYS_PER_SIDE) continue;

      // Oriente la paire : A = la plus régulière des deux, pour des phrases
      // naturelles (« quand tu fais [l'habitude solide], tu fais aussi... »).
      if (n01 + n11 > n10 + n11) {
        [first, second] = [second, first];
        [n10, n01] = [n01, n10];
      }

      const whenA = n11 + n10;
      const whenNotA = n01 + n00;
      results.push({
        a: first,
        b: second,
        phi,
        pctWhenA: whenA === 0 ? 0 : Math.round((n11 / whenA) * 100),
        pctWhenNotA: whenNotA === 0 ? 0 : Math.round((n01 / whenNotA) * 100),
        sample,
      });
    }
  }

  results.sort((x, y) => Math.abs(y.phi) - Math.abs(x.phi));
  return results;
}
