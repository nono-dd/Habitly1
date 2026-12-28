import { useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';
import './launchIntro.css';

/** Durées du fichier de mouvement ; `MEASURE_MS` précède de peu le retrait du bleu. */
const TOTAL_MS = 2350;
const MEASURE_MS = 1600;
const CALM_HOLD_MS = 600;
const CALM_TOTAL_MS = 800;

/** Largeur du nom et haut de ses lettres, en corps. */
const WORD_EM = 3.3652;
const TOP_EM = 0.074;

const visible = (selector: string) =>
  [...document.querySelectorAll(selector)].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0 && r.top < innerHeight);

/** Où le nom se forme, où il va, et l'en-tête que le bleu devient : lus sur l'écran prêt dessous. */
function place() {
  const { innerWidth: w, innerHeight: h } = window;
  const wide = w >= 768;
  const size = wide ? Math.min(150, w * 0.13) : Math.min(96, 68 + ((w - 320) * 12) / 70);
  const logo = visible('.launch-content [data-logo]');
  const header = visible('.launch-content header');
  // L'accueil attend un peu plus bas (cf. `intro-monte`) : on vise sa place finale.
  const shift = document.querySelector('.launch-content')?.getBoundingClientRect().top ?? 0;
  const scale = logo ? logo.width / (WORD_EM * size) : 0.45;
  return {
    wide,
    // Sans logo à l'arrivée, le nom laisse sa place au bonjour.
    fades: !logo,
    style: {
      '--corps': `${size}px`,
      '--x0': `${(w - WORD_EM * size) / 2}px`,
      '--y0': `${(h - size) / 2}px`,
      '--x1': `${logo ? logo.left : w < 360 ? 16 : 20}px`,
      '--y1': `${logo ? logo.top - shift - TOP_EM * size * scale : 30}px`,
      '--k': String(scale),
      '--haut': `${header ? header.bottom - shift : 222}px`,
      '--gauche': `${header?.left ?? 0}px`,
    } as CSSProperties,
  };
}

/**
 * Huit marches deviennent le nom, puis l'accueil apparaît. Uniquement au démarrage de
 * l'app ; un appui ou une touche y mène aussitôt. L'accueil est déjà là dessous, et les
 * lecteurs d'écran commencent par lui.
 */
export function LaunchIntro({ children }: { children: ReactNode }) {
  const [finished, setFinished] = useState(false);
  const [calm] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [leaving, setLeaving] = useState(false);
  const [layout, setLayout] = useState(place);

  useLayoutEffect(() => setLayout(place()), []);
  useEffect(() => {
    if (finished) return;
    const finish = () => setFinished(true);
    const timers = calm
      ? [window.setTimeout(() => setLeaving(true), CALM_HOLD_MS), window.setTimeout(finish, CALM_TOTAL_MS)]
      : [window.setTimeout(() => setLayout(place()), MEASURE_MS), window.setTimeout(finish, TOTAL_MS)];
    window.addEventListener('keydown', finish);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.removeEventListener('keydown', finish);
    };
  }, [finished, calm]);

  return (
    <>
      <div className={`launch-content ${finished || calm ? '' : 'intro-monte'}`}>{children}</div>
      {!finished && (
        <div
          className={`intro ${layout.wide ? 'ordi' : 'mob'} ${layout.fades ? 'efface' : ''} ${calm ? 'intro-calme' : ''} ${leaving ? 'intro-part' : ''}`}
          style={layout.style}
          aria-hidden="true"
          onClick={() => setFinished(true)}
        >
          <div className="nappe" />
          {layout.wide && !calm && <div className="panneau" />}
          <div className="mot">
            {[...'Hability'].map((letter, i) => (
              <span key={i} className={`l l${i}`}>
                <b>{letter}</b>
                <i />
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
