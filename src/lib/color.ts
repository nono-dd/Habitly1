import type { Habit } from '../db/types.ts';
import type { HeatCell } from './heatmap.ts';
import { trackingOf } from './tracking.ts';

/** Utilitaires couleur purs. */

/** Convertit un hex (#rrggbb) en rgba avec l'alpha donné. Sert aux fonds teintés
 *  des pastilles d'icône (cf. `hexTint` du design, alpha .14 par défaut). */
export function tint(hex: string, alpha = 0.14): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Opacité par niveau d'intensité de cellule (cf. `cellIntensity`). Le niveau 1
 *  est déjà un jour RÉUSSI : il doit se voir comme tel sur fond clair, d'où un
 *  plancher haut. Index 0 conservé pour l'indexation directe. */
export const INTENSITY_ALPHA: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0,
  1: 0.6,
  2: 0.74,
  3: 0.87,
  4: 1,
};

/** Couleur d'une case de la grille d'une habitude, partagée par l'accueil et la
 *  fiche. « Fait / pas fait » n'a pas de degré : l'aplat est plein. */
export function cellColor(habit: Habit, cell: HeatCell): string {
  if (cell.state === 'future') return 'transparent';
  if (cell.state === 'empty') return 'var(--color-surface-2)';
  if (trackingOf(habit).type === 'BOOLEAN') return habit.color;
  return tint(habit.color, INTENSITY_ALPHA[cell.level]);
}
