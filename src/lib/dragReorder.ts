/**
 * Géométrie du glisser-déposer de l'accueil. Pur, testé — l'écoute des événements
 * pointeur reste dans le composant (`HomeScreen`), la persistance dans
 * `hooks/useHabits` (`reorderHabits`) et le report sur la liste complète dans
 * `lib/habitOrder` (`applySubsetOrder`).
 *
 * Modèle : chaque carte affichée occupe un EMPLACEMENT de position fixe dans le
 * conteneur. Glisser une carte revient à choisir l'emplacement que son centre
 * vise ; les cartes changent d'emplacement, les emplacements ne bougent pas.
 * Rien ici ne suppose une colonne unique — la même fonction sert la liste
 * compacte (1 colonne) et la grille détaillée (2 ou 3 colonnes).
 */

export interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Index de l'emplacement dont le centre est le plus proche du point donné,
 * `-1` si la liste est vide. Distance euclidienne : viser la gouttière entre
 * deux cartes retombe naturellement sur la plus proche, sans cas particulier.
 * En cas d'égalité stricte, le premier emplacement gagne (ordre stable).
 */
export function nearestSlot(slots: Slot[], x: number, y: number): number {
  let best = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!;
    const dx = s.x + s.w / 2 - x;
    const dy = s.y + s.h / 2 - y;
    const dist = dx * dx + dy * dy; // pas de racine : seul l'ordre compte
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/** Déplace un élément d'un index à un autre. Copie ; indices bornés à la liste. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  if (next.length === 0) return next;
  const last = next.length - 1;
  const f = Math.max(0, Math.min(last, from));
  const t = Math.max(0, Math.min(last, to));
  if (f === t) return next;
  const [moved] = next.splice(f, 1);
  next.splice(t, 0, moved!);
  return next;
}
