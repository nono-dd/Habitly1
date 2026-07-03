import type { Habit } from '../db/types.ts';
import type { HeatCell } from './heatmap.ts';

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

/** Opacité par niveau d'intensité de cellule heatmap (cf. `cellIntensity`),
 *  façon paliers GitHub. Index 0 non utilisé par `cellColor` (une cellule de
 *  niveau 0 retombe sur le gris neutre), conservé pour l'indexation directe. */
export const INTENSITY_ALPHA: Record<0 | 1 | 2 | 3 | 4, number> = {
  0: 0,
  1: 0.35,
  2: 0.55,
  3: 0.75,
  4: 1,
};

const CELL_EMPTY = '#262A33';
const CELL_FUTURE = '#191B21';

/** Couleur d'une cellule de heatmap par-habitude : teinte de `habit.color` à
 *  l'intensité du jour si `filled`, gris neutres existants sinon. Centralise le
 *  mapping état/niveau → couleur pour la mini-grille (Home) et la grande grille
 *  (Détail), qui doivent rester visuellement identiques. */
export function cellColor(habit: Habit, cell: HeatCell): string {
  if (cell.state === 'future') return CELL_FUTURE;
  if (cell.state === 'empty') return CELL_EMPTY;
  return tint(habit.color, INTENSITY_ALPHA[cell.level]);
}
