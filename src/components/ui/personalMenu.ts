import { createContext, useContext } from 'react';

/** Accès au menu personnel depuis l'en-tête de chaque écran : l'initiale et de quoi l'ouvrir. */
export const PersonalMenuContext = createContext<{ initial: string; open: () => void } | null>(null);

export const usePersonalMenu = () => useContext(PersonalMenuContext);
