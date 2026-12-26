import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { focusField } from '../components/ui/a11y.ts';

/** Ce qui ne va pas, par id de champ, dans l'ordre de l'écran. `false` ou '' : rien à dire. */
export type Problems = Record<string, string | false>;

/**
 * Contrôle d'un formulaire, le même partout.
 *
 * Le bouton n'est jamais grisé : il ne dirait pas ce qui manque. Le clic montre les
 * messages et mène au premier champ à compléter ; un message disparaît dès que son champ
 * est corrigé, puisqu'il se recalcule à chaque frappe.
 *
 * @param reveal prépare l'affichage du champ fautif (section repliée) avant le focus.
 */
export function useFormCheck(problems: Problems, reveal?: (id: string) => void) {
  /** Reprocher un champ vide avant toute tentative serait hostile. */
  const [tried, setTried] = useState(false);
  /** Envoi en cours : Entrée tapée deux fois enregistrerait deux fois. */
  const sending = useRef(false);

  const error = (id: string): string | undefined => (tried && problems[id]) || undefined;

  return {
    error,
    /** À étaler sur le champ : son message lui est relié pour les lecteurs d'écran. */
    field: (id: string) => ({
      id,
      'aria-invalid': error(id) !== undefined,
      'aria-describedby': error(id) ? `${id}-erreur` : undefined,
    }),
    async submit(save: () => unknown): Promise<void> {
      if (sending.current) return;
      const wrong = Object.keys(problems).find((id) => problems[id]);
      if (wrong) {
        // Rendu tout de suite : un champ replié ne peut pas recevoir le focus, et le
        // message doit être là quand le champ est annoncé.
        flushSync(() => {
          setTried(true);
          reveal?.(wrong);
        });
        focusField(wrong);
        return;
      }
      sending.current = true;
      try {
        await save();
        // Le formulaire peut rester affiché, vidé : il ne doit rien reprocher.
        setTried(false);
      } finally {
        sending.current = false;
      }
    },
    /** Repart sans reproche (modèle choisi, passage à une autre saisie). */
    forget: () => setTried(false),
  };
}
