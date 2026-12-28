import type { CSSProperties } from 'react';

/** La montée d'un objectif, du bleu vers le vert ; le vert complet attend la cible. */
const CLIMB = ['#6c86ff', '#5195fd', '#1da3fe', '#01afed', '#0cb9df', '#00c2d5', '#11cac9', '#18d2bc', '#12dba9', '#2fe38c'];

/** Remplissage de `count` marches pour un avancement de 0 à 1. */
export const stepFills = (ratio: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => Math.min(1, Math.max(0, ratio * count - i)));

/**
 * L'escalier d'Hability. Purement visuel : la valeur est toujours écrite à côté.
 * `climb` : cartes d'objectifs (fond nuit, couleurs de la montée).
 */
export function Marches({
  fills,
  climb = false,
  reached = false,
  jump = false,
  className = '',
}: {
  fills: readonly number[];
  climb?: boolean;
  /** Cible atteinte : toutes les marches passent au vert. */
  reached?: boolean;
  /** Journée complète : les marches sautent l'une après l'autre. */
  jump?: boolean;
  className?: string;
}) {
  const last = Math.max(1, fills.length - 1);
  return (
    <span
      aria-hidden="true"
      className={`marches ${climb ? 'nuit' : ''} ${fills.length > 12 ? 'serre' : ''} ${jump ? 'saut' : ''} ${className}`}
    >
      {fills.map((fill, i) => (
        <span key={i} style={{ height: `${fills.length === 1 ? 100 : 30 + (70 * i) / last}%`, '--i': i } as CSSProperties}>
          <span
            style={{
              height: `${(reached ? 1 : fill) * 100}%`,
              ...(climb && !reached ? { background: CLIMB[Math.round((i / last) * 9)] } : {}),
            }}
          />
        </span>
      ))}
    </span>
  );
}
