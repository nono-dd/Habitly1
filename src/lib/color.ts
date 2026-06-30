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
