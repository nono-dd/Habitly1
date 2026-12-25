import { useState } from 'react';

/** `auto` suit le réglage clair/sombre de l'appareil. */
export type Theme = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'habit-tracker:theme';

function loadTheme(): Theme {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === 'light' || raw === 'dark' ? raw : 'auto';
}

/**
 * Thème de l'app — une préférence d'affichage propre à l'appareil, donc en
 * localStorage et hors des sauvegardes. Appliqué par l'attribut `data-theme` de
 * `<html>` (cf. design-system/base.css) ; au démarrage, c'est index.html qui le
 * pose, avant le premier rendu.
 */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(loadTheme);

  function update(next: Theme) {
    setTheme(next);
    if (next === 'auto') {
      localStorage.removeItem(STORAGE_KEY);
      delete document.documentElement.dataset.theme;
    } else {
      localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.dataset.theme = next;
    }
  }

  return [theme, update];
}
