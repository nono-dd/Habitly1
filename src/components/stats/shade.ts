/** Encre d'une case de calendrier, toutes habitudes mêlées : plus on a tenu, plus elle fonce. */
export const dayShade = (ratio: number) =>
  `color-mix(in srgb, var(--color-ink) ${inkShare(ratio)}%, var(--color-surface-2))`;

/** Part d'encre d'une case. Le palier à 50 % saute les gris moyens, sur lesquels
 *  ni le texte clair ni le texte foncé ne se lit. */
function inkShare(ratio: number): number {
  return ratio >= 50 ? 62 + (ratio - 50) * 0.76 : ratio * 0.4;
}
