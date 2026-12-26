// @vitest-environment jsdom
import { useState } from 'react';
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { useDragReorder } from './useDragReorder.ts';

/* Emplacements simulés : jsdom ne fait aucune mise en page, `getBoundingClientRect`
   renvoie des zéros. On le remplace par une grille déterministe de cartes 100×100
   espacées de 10 px, dont le nombre de colonnes varie selon le test. */
let colonnes = 1;

beforeAll(() => {
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const parent = this.parentElement;
    const i = parent ? [...parent.children].indexOf(this) : 0;
    const x = (i % colonnes) * 110;
    const y = Math.floor(i / colonnes) * 110;
    return {
      x, y, left: x, top: y, right: x + 100, bottom: y + 100, width: 100, height: 100,
      toJSON: () => ({}),
    } as DOMRect;
  };
});

/** Événement pointeur : jsdom n'implémente pas `PointerEvent`, un `MouseEvent`
 *  portant `pointerType` suffit à React comme au hook. */
function pointeur(type: string, x: number, y: number, pointerType = 'mouse') {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  Object.defineProperty(ev, 'pointerType', { value: pointerType });
  return ev;
}

const centre = (i: number) => ({
  x: (i % colonnes) * 110 + 50,
  y: Math.floor(i / colonnes) * 110 + 50,
});

const saisir = (id: string, i: number, pointerType = 'mouse') => {
  const c = centre(i);
  act(() => {
    screen.getByTestId(`carte-${id}`).dispatchEvent(pointeur('pointerdown', c.x, c.y, pointerType));
  });
};
const deplacer = (i: number, pointerType = 'mouse') => {
  const c = centre(i);
  act(() => {
    window.dispatchEvent(pointeur('pointermove', c.x, c.y, pointerType));
  });
};
const relacher = (pointerType = 'mouse') => {
  act(() => {
    window.dispatchEvent(pointeur('pointerup', 0, 0, pointerType));
  });
};

function Liste({
  ids: initiaux,
  onReorder,
  onOpen,
}: {
  ids: string[];
  onReorder: (ids: string[]) => void;
  onOpen?: (id: string) => void;
}) {
  const [ids, setIds] = useState(initiaux);
  const { onPointerDown, drag, order, isAfterDrag, reset } = useDragReorder((suivants) => {
    setIds(suivants);
    onReorder(suivants);
  });
  const affiches = order ?? ids;
  return (
    <div>
      <button data-testid="reset" onClick={reset}>
        reset
      </button>
      <div data-testid="liste">
        {affiches.map((id) => (
          <div
            key={id}
            data-testid={`carte-${id}`}
            data-decalage={drag?.id === id ? `${drag.dx},${drag.dy}` : ''}
            onPointerDown={(e) => onPointerDown(e, id, affiches)}
            onClick={() => {
              if (!isAfterDrag()) onOpen?.(id);
            }}
          />
        ))}
      </div>
    </div>
  );
}

const ordreAffiche = () =>
  [...screen.getByTestId('liste').children].map((el) =>
    (el as HTMLElement).dataset['testid']!.replace('carte-', ''),
  );

beforeEach(() => {
  colonnes = 1;
});
afterEach(() => {
  cleanup();
});

describe('useDragReorder — souris', () => {
  it('un mouvement suffisant déclenche le glissé et annonce le nouvel ordre', () => {
    const onReorder = vi.fn();
    render(<Liste ids={['a', 'b', 'c', 'd']} onReorder={onReorder} />);

    saisir('a', 0);
    deplacer(2); // centre du 3e emplacement
    expect(ordreAffiche()).toEqual(['b', 'c', 'a', 'd']);

    relacher();
    expect(onReorder).toHaveBeenCalledWith(['b', 'c', 'a', 'd']);
  });

  it('un mouvement sous le seuil ne déclenche rien', () => {
    const onReorder = vi.fn();
    render(<Liste ids={['a', 'b', 'c']} onReorder={onReorder} />);

    saisir('a', 0);
    act(() => {
      window.dispatchEvent(pointeur('pointermove', 52, 53)); // ~3,6 px
    });
    relacher();

    expect(ordreAffiche()).toEqual(['a', 'b', 'c']);
    expect(onReorder).not.toHaveBeenCalled();
  });

  it('un clic sans mouvement laisse passer l’ouverture de la carte', () => {
    const onOpen = vi.fn();
    render(<Liste ids={['a', 'b']} onReorder={vi.fn()} onOpen={onOpen} />);

    saisir('a', 0);
    relacher();
    act(() => {
      screen.getByTestId('carte-a').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onOpen).toHaveBeenCalledWith('a');
  });

  it('après un glissé, le clic qui suit est avalé', () => {
    const onOpen = vi.fn();
    render(<Liste ids={['a', 'b', 'c']} onReorder={vi.fn()} onOpen={onOpen} />);

    saisir('a', 0);
    deplacer(1);
    relacher();
    act(() => {
      screen.getByTestId('carte-a').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onOpen).not.toHaveBeenCalled();
  });

  it('expose le décalage visuel de la carte saisie', () => {
    render(<Liste ids={['a', 'b', 'c']} onReorder={vi.fn()} />);

    saisir('a', 0);
    act(() => {
      window.dispatchEvent(pointeur('pointermove', 70, 80));
    });

    // Saisie au centre (50,50) → décalage (20,30), sans changement d'emplacement.
    expect(screen.getByTestId('carte-a').dataset['decalage']).toBe('20,30');
  });
});

describe('useDragReorder — grille multi-colonnes', () => {
  it('un déplacement purement horizontal réordonne', () => {
    colonnes = 2;
    const onReorder = vi.fn();
    render(<Liste ids={['a', 'b', 'c', 'd']} onReorder={onReorder} />);

    saisir('a', 0);
    deplacer(1); // même ligne, colonne de droite
    relacher();

    expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c', 'd']);
  });

  it('un déplacement en diagonale vise le bon emplacement', () => {
    colonnes = 2;
    const onReorder = vi.fn();
    render(<Liste ids={['a', 'b', 'c', 'd']} onReorder={onReorder} />);

    saisir('a', 0);
    deplacer(3); // ligne 2, colonne 2
    relacher();

    expect(onReorder).toHaveBeenCalledWith(['b', 'c', 'd', 'a']);
  });
});

describe('useDragReorder — tactile', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('un mouvement avant l’appui long est un scroll, pas un glissé', () => {
    const onReorder = vi.fn();
    render(<Liste ids={['a', 'b', 'c']} onReorder={onReorder} />);

    saisir('a', 0, 'touch');
    deplacer(2, 'touch');
    act(() => {
      vi.advanceTimersByTime(500); // l'appui long ne doit plus pouvoir s'armer
    });
    deplacer(2, 'touch');
    relacher('touch');

    expect(ordreAffiche()).toEqual(['a', 'b', 'c']);
    expect(onReorder).not.toHaveBeenCalled();
  });

  it('appui long immobile puis mouvement : le glissé opère', () => {
    const onReorder = vi.fn();
    render(<Liste ids={['a', 'b', 'c']} onReorder={onReorder} />);

    saisir('a', 0, 'touch');
    act(() => {
      vi.advanceTimersByTime(400);
    });
    deplacer(2, 'touch');
    relacher('touch');

    expect(onReorder).toHaveBeenCalledWith(['b', 'c', 'a']);
  });

  it('la garde anti-clic se relâche au tick suivant', () => {
    const onOpen = vi.fn();
    render(<Liste ids={['a', 'b', 'c']} onReorder={vi.fn()} onOpen={onOpen} />);

    saisir('a', 0, 'touch');
    act(() => {
      vi.advanceTimersByTime(400);
    });
    deplacer(1, 'touch');
    relacher('touch');
    act(() => {
      vi.advanceTimersByTime(1);
    });

    act(() => {
      screen.getByTestId('carte-a').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onOpen).toHaveBeenCalledWith('a');
  });
});

describe('useDragReorder — reset', () => {
  it('abandonne l’ordre local au profit de celui de l’appelant', () => {
    render(<Liste ids={['a', 'b', 'c']} onReorder={vi.fn()} />);

    saisir('a', 0);
    deplacer(2);
    expect(ordreAffiche()).toEqual(['b', 'c', 'a']);

    // Relâché : l'appelant a repris l'ordre, `reset` doit être sans effet visible.
    relacher();
    act(() => screen.getByTestId('reset').click());
    expect(ordreAffiche()).toEqual(['b', 'c', 'a']);
  });
});
