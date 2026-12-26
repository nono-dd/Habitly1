import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createStore } from '../lib/store.ts';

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
}

const notice = createStore<Notice | null>(null);

export const showNotice = (next: Notice): void => notice.set(next);

/** Confirme un enregistrement. Court : il n'y a rien à faire, seulement à savoir. */
export function confirmSaved(message: string): void {
  if (!notice.get()?.keep) showNotice({ message, seconds: 6 });
}

/** Sans argument, retire le message affiché ; avec, seulement si c'est celui-là. */
export function dismissNotice(shown?: Notice): void {
  if (!shown || notice.get() === shown) notice.set(null);
}

/** Changement d'écran : un message sans durée ne valait que pour le précédent. */
export function dismissLastingNotice(): void {
  if (notice.get()?.seconds === undefined) notice.set(null);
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
          for (const r of [...rows].reverse()) await restore(r);
        },
      },
    };
    last.current = { rows, notice: next };
    showNotice(next);
  };
}
