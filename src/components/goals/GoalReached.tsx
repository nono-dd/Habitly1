import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from '../ui/Icon.tsx';
import './goalReached.css';

const SEEN_KEY = 'habit-tracker:goals-celebrated';
const DURATION_MS = 2600;

function seen(): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}
function remember(ids: string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids));
  } catch {
    // Au pire, la fête se rejoue : rien d'autre n'en dépend.
  }
}

/** Marches qui s'échappent : où elles vont, comment elles tournent, leur couleur. */
const SPARKS = [
  [-150, -96, -50, 'green'],
  [-96, -128, 30, 'rose'],
  [-40, -140, 80, 'green'],
  [18, -120, -20, 'night'],
  [54, -84, 60, 'green'],
  [-190, -50, 15, 'night'],
  [58, 40, 100, 'green'],
  [-60, 118, 40, 'rose'],
  [20, 124, -70, 'night'],
] as const;

/**
 * « Cible atteinte », une seule fois par objectif ou défi : à l'enregistrement qui l'atteint, ou à
 * la première ouverture si une habitude l'a menée là. Repasser sous la cible la réarme.
 * Rien n'est bloqué, et le même message est écrit sous la carte : les lecteurs d'écran
 * l'ignorent.
 */
export function GoalReached({ goalId, reached, label = 'Cible atteinte' }: { goalId: string; reached: boolean; label?: string }) {
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const ids = seen();
    if (!reached) {
      setPlaying(false);
      if (ids.includes(goalId)) remember(ids.filter((id) => id !== goalId));
      return;
    }
    if (ids.includes(goalId)) return;
    remember([...ids, goalId]);
    setPlaying(true);
  }, [goalId, reached]);
  useEffect(() => {
    if (!playing) return;
    // La carte peut être plus haut que le champ qu'on vient de remplir : sans cela, la fête
    // se jouerait hors de l'écran, et une seule fois.
    const { top = 0, bottom = 0 } = box.current?.getBoundingClientRect() ?? {};
    if (top < 80 || bottom > window.innerHeight - 80) {
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      box.current?.scrollIntoView?.({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    }
    const id = window.setTimeout(() => setPlaying(false), DURATION_MS);
    return () => window.clearTimeout(id);
  }, [playing]);

  if (!playing) return null;
  return (
    <span ref={box} className="atteint" aria-hidden="true">
      {SPARKS.map(([x, y, turn, color]) => (
        <i key={`${x}${y}`} className={color} style={{ '--x': `${x}px`, '--y': `${y}px`, '--r': `${turn}deg` } as CSSProperties} />
      ))}
      <span className="vert">
        <span className="mot titre">
          <Icon name="check" size={34} stroke={3.4} />
          {label}
        </span>
      </span>
    </span>
  );
}
