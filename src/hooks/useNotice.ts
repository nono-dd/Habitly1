import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createStore } from '../lib/store.ts';
import { forgetUndo, rememberUndo } from './useUndo.ts';

/**
 * Message en bas de l'app après une action, avec de quoi revenir dessus. Un seul à
 * la fois, affiché par `NoticeBar` ; n'importe quel écran peut en poser un.
 */
export interface Notice {
  message: string;
  action?: { label: string; description?: string; run: () => unknown };
  /** Durée d'affichage. Sans elle, le message reste jusqu'à ce qu'on le ferme ou
   *  qu'on quitte l'écran : à réserver aux actions sans autre retour possible. */
  seconds?: number;
  /** Seul retour possible sur une suppression : une simple confirmation ne l'efface pas. */
  keep?: boolean;
  /** Posé par `showNotice` : ce que Ctrl+Z défait. */
  undo?: () => unknown;
  /** Bonne nouvelle (un badge) : elle laisse passer les autres messages, puis revient. */
  news?: boolean;
  /** Échec : annoncé comme une alerte, sans la coche d'une réussite. */
  error?: boolean;
}

const notice = createStore<Notice | null>(null);
/** Nouvelle qui attend que le message affiché s'en aille. */
let waiting: Notice | null = null;

export function showNotice(next: Notice): void {
  const shown = notice.get();
  // Une confirmation qui remplace l'action retire aussi son raccourci clavier.
  forgetUndo(shown?.undo);
  if (shown?.news && !next.news) waiting = shown;
  if (next.action?.label === 'Annuler') {
    const { run } = next.action;
    // Le même geste qu'au clic, pour Ctrl+Z.
    next.undo = () => {
      dismissNotice(next);
      return run();
    };
    rememberUndo(next.undo);
  }
  notice.set(next);
}

/** Annonce une nouvelle sans effacer un « Annuler » ou une confirmation en cours. */
export function announce(message: string): void {
  const next: Notice = { message, seconds: 8, news: true };
  const shown = notice.get();
  if (shown && !shown.news) waiting = next;
  else notice.set(next);
}

function close(): void {
  const next = waiting;
  waiting = null;
  notice.set(next);
}

/** Confirme un enregistrement. Court : il n'y a rien à faire, seulement à savoir. */
export function confirmSaved(message: string): void {
  if (!notice.get()?.keep) showNotice({ message, seconds: 6 });
}

/** Sans argument, retire le message affiché ; avec, seulement si c'est celui-là. */
export function dismissNotice(shown?: Notice): void {
  forgetUndo(shown?.undo ?? notice.get()?.undo);
  if (!shown || notice.get() === shown) close();
}

/** Changement d'écran : un message sans durée ne valait que pour le précédent. */
export function dismissLastingNotice(): void {
  if (notice.get() && notice.get()?.seconds === undefined) dismissNotice();
}

export const useNotice = (): Notice | null => useSyncExternalStore(notice.subscribe, notice.get);

/**
 * Suppression immédiate, qu'un « Annuler » défait. Plusieurs suppressions de suite se
 * reprennent ensemble : un nouveau message effacerait sinon le retour de la précédente.
 *
 * @param remove rend la ligne retirée, pour la remettre telle quelle.
 */
export function useUndoDelete<T>(
  remove: (id: string) => Promise<T | undefined>,
  restore: (row: T) => Promise<void>,
  message: (count: number) => string,
): (id: string) => Promise<void> {
  const last = useRef<{ rows: T[]; notice: Notice } | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (last.current) dismissNotice(last.current.notice);
    };
  }, []);

  return async (id) => {
    const row = await remove(id);
    if (row === undefined || !mounted.current) return;
    const rows = last.current && last.current.notice === notice.get() ? [...last.current.rows, row] : [row];
    const next: Notice = {
      message: message(rows.length),
      keep: true,
      action: {
        label: 'Annuler',
        run: async () => {
          // La dernière partie revient d'abord : chacune retrouve ainsi sa place.
          let failures = 0;
          for (const r of [...rows].reverse()) {
            try { await restore(r); } catch { failures++; }
          }
          if (failures) showNotice({ message: failures === rows.length
            ? 'Annulation impossible. Les données ont peut-être changé.'
            : `${rows.length - failures} données restaurées. ${failures} n’ont pas pu être restaurées.` });
        },
      },
    };
    last.current = { rows, notice: next };
    showNotice(next);
  };
}
