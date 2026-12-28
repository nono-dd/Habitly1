/** Vert d'une case de calendrier, toutes habitudes mêlées : plus on a tenu, plus il est franc.
 *  L'encre se lit sur toute l'échelle. */
export const dayShade = (ratio: number) =>
  `color-mix(in srgb, var(--color-progress) ${Math.round(Math.min(100, Math.max(0, ratio)))}%, var(--color-surface-2))`;
