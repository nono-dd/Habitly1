/**
 * Les Sheet sont des portails frères de #root. Une pile unique rend uniquement
 * le dialogue supérieur interactif, y compris pour le clavier et l'arbre a11y.
 * On ne retire que les attributs inert posés par cette pile.
 */
const layers: HTMLElement[] = [];
const isolated = new Set<HTMLElement>();

function reconcile(removed?: HTMLElement) {
  const top = layers.at(-1);
  for (const element of isolated) {
    if (!top || element === top || element === removed || !element.isConnected) {
      element.removeAttribute('inert');
      isolated.delete(element);
    }
  }
  if (!top) return;
  for (const element of document.body.children) {
    if (!(element instanceof HTMLElement) || element === top || element === removed ||
        ['SCRIPT', 'STYLE', 'LINK'].includes(element.tagName) || element.hasAttribute('inert')) continue;
    element.setAttribute('inert', '');
    isolated.add(element);
  }
}

export function activateModal(overlay: HTMLElement): () => void {
  layers.push(overlay);
  reconcile();
  return () => {
    const index = layers.lastIndexOf(overlay);
    if (index < 0) return;
    layers.splice(index, 1);
    reconcile(overlay);
  };
}

export function topModal(): HTMLElement | undefined {
  return layers.at(-1);
}
