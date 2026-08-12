import { useCallback, useEffect, useState } from 'react';

/**
 * Filet de sécurité pour les écritures « feu et oubli ».
 *
 * L'app compte une trentaine d'appels de la forme `void maPromesse()` —
 * réorganiser, archiver, cocher une étape, supprimer un défi… Sans `.catch`, un
 * refus de Dexie (quota dépassé, base fermée par le navigateur, mode privé) ne
 * produit RIEN à l'écran : le geste semble simplement ne pas avoir pris.
 *
 * Plutôt que d'envelopper chaque appel — répétitif, et on en oublierait —, on
 * écoute l'événement que toute promesse rejetée sans gestionnaire déclenche.
 * Couverture totale, y compris pour le code écrit demain.
 *
 * Contrepartie assumée : l'événement ne dit pas QUELLE action a échoué, le
 * message reste donc générique. Les rejets déjà traités (check-in optimiste,
 * `useAsyncAction`) n'arrivent jamais ici — ils ont leur propre message, plus
 * précis. La cause exacte part dans la console pour le diagnostic.
 */
const MESSAGE =
  'Quelque chose n’a pas pu être enregistré. Réessaie — si ça persiste, exporte tes données par précaution.';

export function useWriteErrors(): { message: string | null; dismiss: () => void } {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    function handle(event: PromiseRejectionEvent) {
      console.error('Écriture non aboutie :', event.reason);
      setMessage(MESSAGE);
    }
    window.addEventListener('unhandledrejection', handle);
    return () => window.removeEventListener('unhandledrejection', handle);
  }, []);

  const dismiss = useCallback(() => setMessage(null), []);

  return { message, dismiss };
}
