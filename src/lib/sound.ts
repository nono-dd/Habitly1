/**
 * Son de fin de chronomètre — Web Audio, aucun asset. Les navigateurs exigent
 * un geste utilisateur pour démarrer l'audio : `armTimerSound()` doit être
 * appelé depuis le clic « Démarrer » (crée/réveille l'AudioContext), après quoi
 * `playTimerDone()` peut sonner plus tard depuis un timer.
 */

let ctx: AudioContext | null = null;

/** À appeler depuis un geste utilisateur (clic Démarrer). Sans effet sinon. */
export function armTimerSound(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null; // Web Audio indisponible : le chrono s'arrêtera silencieusement
  }
}

type Note = readonly [freq: number, start: number];

/** Silencieux si le contexte n'a pas pu être armé. */
function play(notes: readonly Note[]): void {
  if (!ctx || ctx.state !== 'running') return;
  const t0 = ctx.currentTime;
  for (const [freq, start] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0 + start);
    gain.gain.linearRampToValueAtTime(0.25, t0 + start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + start + 0.35);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + start);
    osc.stop(t0 + start + 0.4);
  }
}

/** Double bip doux (la²/mi³) : la session est finie. */
export const playTimerDone = (): void => play([[880, 0], [1318.5, 0.18]]);

/** Deux notes vives pour repartir, une grave pour souffler : on les distingue sans regarder. */
export const playPhase = (kind: 'work' | 'rest'): void =>
  play(kind === 'work' ? [[988, 0], [988, 0.2]] : [[523, 0]]);
