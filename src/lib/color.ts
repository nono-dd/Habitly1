import type { Habit } from '../db/types.ts';
import type { DayState } from './dayState.ts';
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

/**
 * Apparence d'un jour, partagée par toutes les vues (cf. lib/dayState). Une règle :
 * l'aplat de couleur veut dire « fait », et lui seul. Les autres états se
 * distinguent par leur FORME, pas par une autre couleur : case vide (manqué), case
 * cerclée (gelé), trait (en pause), point (rien de prévu), contour (à faire).
 *
 * `big` : une case du tableau ou de la semaine, par opposition aux grilles.
 */
export function cellStyle(
  habit: Habit,
  cell: { state: DayState; level: HeatCell['level'] },
  big = false,
): { background: string; boxShadow?: string } {
  const mark = 'var(--color-control)';
  switch (cell.state) {
    case 'done':
      // « Fait / pas fait » n'a pas de degré : l'aplat est plein.
      return {
        background:
          trackingOf(habit).type === 'BOOLEAN'
            ? habit.color
            : tint(habit.color, INTENSITY_ALPHA[cell.level]),
      };
    case 'unknown':
      return { background: 'repeating-linear-gradient(135deg, transparent 0 3px, var(--color-control) 3px 4px)' };
    case 'partial':
      return { background: `linear-gradient(to top, ${habit.color} 50%, var(--color-surface-2) 50%)` };
    case 'missed':
      return { background: 'var(--color-surface-2)' };
    case 'frozen':
      return {
        background: 'var(--color-surface-2)',
        boxShadow: `inset 0 0 0 ${big ? 2 : 1.5}px ${habit.color}`,
      };
    case 'todo':
      return { background: 'transparent', boxShadow: `inset 0 0 0 ${big ? 2 : 1.5}px ${mark}` };
    case 'rest': {
      const r = big ? 3 : 1.5;
      return { background: `radial-gradient(circle, ${mark} ${r}px, transparent ${r + 0.5}px)` };
    }
    case 'paused':
      return {
        background: `linear-gradient(${mark}, ${mark}) center / ${big ? '14px 3px' : '60% 2px'} no-repeat`,
      };
    case 'future':
      return { background: 'transparent' };
  }
}

/** `cellStyle`, avec une coche sur les jours faits : une couleur claire se distingue mal
 *  d'une case vide, et la couleur seule ne parle pas à tout le monde. Peinte en fond,
 *  sans élément de plus : une grille en compte des centaines. */
export function markedCellStyle(
  habit: Habit,
  cell: { state: DayState; level: HeatCell['level'] },
): { background: string; boxShadow?: string } {
  const style = cellStyle(habit, cell);
  return cell.state === 'done' ? { background: `var(--mark-done), ${style.background}` } : style;
}
