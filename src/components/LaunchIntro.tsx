import { useEffect, useState, type ReactNode } from 'react';
import { Logo } from './ui/Logo.tsx';
import './launchIntro.css';

/** Uniquement au montage de l'app : naviguer ou revenir à l'onglet ne la rejoue pas. */
export function LaunchIntro({ children }: { children: ReactNode }) {
  const [finished, setFinished] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (finished) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finish = () => setFinished(true);
    const onMotionChange = () => { if (motion.matches) finish(); };
    // Secours indépendant des événements CSS ; nettoyé aussi en StrictMode.
    const timeout = window.setTimeout(finish, 1800);
    motion.addEventListener('change', onMotionChange);
    onMotionChange();
    return () => {
      window.clearTimeout(timeout);
      motion.removeEventListener('change', onMotionChange);
    };
  }, [finished]);

  return (
    <>
      <div
        className={finished ? 'launch-content' : 'launch-content launch-content--entering'}
        inert={!finished}
        aria-hidden={!finished ? true : undefined}
      >
        {children}
      </div>
      {!finished && (
        <div className="launch-intro" aria-label="Bienvenue sur Hability">
          <div className="launch-intro__mark">
            <span className="launch-intro__seed" aria-hidden="true" />
            <div className="launch-intro__reveal">
              <Logo onBlue className="launch-intro__logo" />
            </div>
          </div>
          <button className="launch-intro__skip" onClick={() => setFinished(true)}>
            Passer
          </button>
        </div>
      )}
    </>
  );
}
