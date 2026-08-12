import { useCallback, useRef, useState } from 'react';
import { nearestSlot, moveItem, type Slot } from '../lib/dragReorder.ts';

/**
 * Réorganisation d'une liste par glisser-déposer, indépendante de sa disposition :
 * les emplacements sont MESURÉS dans le DOM à la saisie, donc une colonne, deux
 * ou trois se comportent pareil (cf. lib/dragReorder pour la géométrie, pure et
 * testée à part).
 *
 * Entrées du geste :
 * - souris : le glissé démarre au premier vrai mouvement, comme partout ailleurs
 *   sur un bureau ;
 * - doigt/stylet : ~350 ms d'appui immobile l'arment — sans ce délai, impossible
 *   de distinguer un glissé d'un scroll.
 *
 * Le hook ne persiste rien : il annonce le nouvel ordre AFFICHÉ via `onReorder`,
 * à l'appelant de le reporter sur sa liste complète (cf. `applySubsetOrder`).
 */

/** Distance (px) à parcourir à la souris avant que le glissé s'active. */
const MOUSE_DRAG_THRESHOLD = 6;
/** Au doigt, au-delà de cette distance le geste est un scroll : l'appui long est abandonné. */
const TOUCH_SCROLL_THRESHOLD = 10;
/** Durée de l'appui immobile qui arme le glissé au doigt. */
const LONG_PRESS_MS = 350;

export interface DragState {
  id: string;
  /** Décalage visuel à appliquer à la carte saisie. */
  dx: number;
  dy: number;
}

export interface UseDragReorderResult {
  /** À poser sur chaque carte — qui doit être un enfant DIRECT du conteneur. */
  onPointerDown: (e: React.PointerEvent, id: string) => void;
  /** Carte en cours de déplacement, `null` au repos. */
  drag: DragState | null;
  /** Ordre local pendant le glissé ; `null` = celui de l'appelant fait foi. */
  order: string[] | null;
  /** Vrai juste après un glissé : le click qui suit doit être avalé. */
  isAfterDrag: () => boolean;
  /** Abandonne l'ordre local (la liste source a changé). Sans effet en plein glissé. */
  reset: () => void;
}

export function useDragReorder(
  /** Ordre affiché courant, dans l'ordre du DOM. */
  ids: string[],
  onReorder: (nextIds: string[]) => void,
): UseDragReorderResult {
  const [order, setOrder] = useState<string[] | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  // Lues dans des closures d'événements : toujours la dernière valeur, sans
  // réabonnement à chaque rendu.
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const gesture = useRef({
    draggingId: null as string | null,
    pressTimer: null as number | null,
    /** Position du pointeur correspondant à « la carte est posée dans son
     *  emplacement » — décalée à chaque changement d'emplacement. */
    startX: 0,
    startY: 0,
    /** Point de saisie DANS la carte, pour viser avec son centre et non le curseur. */
    grabDX: 0,
    grabDY: 0,
    cardW: 0,
    cardH: 0,
    slots: [] as Slot[],
    justDragged: false,
    order: [] as string[],
  });

  const reset = useCallback(() => {
    if (!gesture.current.draggingId) setOrder(null);
  }, []);

  const isAfterDrag = useCallback(() => gesture.current.justDragged, []);

  const onPointerDown = useCallback((e: React.PointerEvent, id: string) => {
    const g = gesture.current;
    if (g.pressTimer !== null || g.draggingId) return;

    const card = e.currentTarget as HTMLElement;
    const container = card.parentElement;
    if (!container) return;
    const rect = card.getBoundingClientRect();

    g.justDragged = false;
    g.startX = e.clientX;
    g.startY = e.clientY;
    g.grabDX = e.clientX - rect.left;
    g.grabDY = e.clientY - rect.top;
    g.cardW = rect.width;
    g.cardH = rect.height;
    // Emplacements figés à la saisie : pendant le glissé les cartes en changent,
    // eux ne bougent pas (des lignes de hauteur égale sont donc requises côté CSS).
    g.slots = [...container.children].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const startOrder = [...idsRef.current];
    const isMouse = e.pointerType === 'mouse';

    const cancelPress = () => {
      if (g.pressTimer !== null) {
        clearTimeout(g.pressTimer);
        g.pressTimer = null;
      }
    };

    const startDrag = () => {
      cancelPress();
      g.draggingId = id;
      g.order = startOrder;
      setOrder([...startOrder]);
      setDrag({ id, dx: 0, dy: 0 });
    };

    const move = (ev: PointerEvent) => {
      if (!g.draggingId) {
        const moved = Math.hypot(ev.clientX - g.startX, ev.clientY - g.startY);
        if (isMouse) {
          // Souris : pas d'appui long — rien à scroller au glissé, le mouvement suffit.
          if (moved < MOUSE_DRAG_THRESHOLD) return;
          startDrag();
        } else {
          // Doigt : avant l'activation, un vrai déplacement = scroll, pas un appui long.
          if (moved > TOUCH_SCROLL_THRESHOLD) cancelPress();
          return;
        }
      }
      ev.preventDefault();
      // Ici `g.draggingId === id` : cette closure ne sert qu'à la carte saisie.
      const from = g.order.indexOf(id);
      // La carte vise avec son centre, pas avec le curseur (le point de saisie
      // peut être n'importe où sur la carte).
      const to = nearestSlot(
        g.slots,
        ev.clientX - g.grabDX + g.cardW / 2,
        ev.clientY - g.grabDY + g.cardH / 2,
      );
      if (from !== -1 && to !== -1 && to !== from) {
        g.order = moveItem(g.order, from, to);
        setOrder(g.order);
        // Le point de référence suit la carte dans son nouvel emplacement.
        g.startX += g.slots[to]!.x - g.slots[from]!.x;
        g.startY += g.slots[to]!.y - g.slots[from]!.y;
      }
      setDrag({ id, dx: ev.clientX - g.startX, dy: ev.clientY - g.startY });
    };

    // Une fois le glissé actif, empêche le scroll natif tactile (non-passif).
    const blockTouch = (ev: TouchEvent) => {
      if (g.draggingId) ev.preventDefault();
    };

    const up = () => {
      cancelPress();
      if (g.draggingId) {
        g.justDragged = true; // avale le click qui suit le pointerup
        setTimeout(() => {
          g.justDragged = false;
        }, 0);
        onReorderRef.current(g.order);
        g.draggingId = null;
        setDrag(null);
      }
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('touchmove', blockTouch);
    };

    if (!isMouse) {
      g.pressTimer = window.setTimeout(() => {
        g.pressTimer = null;
        startDrag();
        navigator.vibrate?.(20);
      }, LONG_PRESS_MS);
    }

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('touchmove', blockTouch, { passive: false });
  }, []);

  return { onPointerDown, drag, order, isAfterDrag, reset };
}
