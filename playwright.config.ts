import { defineConfig, devices } from '@playwright/test';

// Un serveur de test local peut déjà servir le build (par exemple dans un
// environnement où le lancement/arrêt automatique de Vite est indisponible).
// Ne pas autoriser une URL distante : les fixtures écrivent dans IndexedDB.
const external = process.env.HABILITY_E2E_BASE_URL;
if (external && !/^http:\/\/127\.0\.0\.1:\d+$/.test(external)) {
  throw new Error('HABILITY_E2E_BASE_URL doit être une adresse de test locale.');
}
const baseURL = external ?? 'http://127.0.0.1:4173';

/**
 * Tests de mise en page, en VRAI navigateur.
 *
 * Pourquoi pas Vitest : jsdom ne calcule aucune géométrie — `getBoundingClientRect`
 * y rend toujours des zéros. Un cadre qui déborde de l'écran, une barre de
 * navigation poussée hors du viewport ou une zone qui refuse de défiler passent
 * donc au travers des types ET des 324 tests unitaires. C'est exactement ce qui
 * s'est produit : il a fallu mesurer à la main dans un navigateur pour le voir.
 *
 * Sur le build de production (`preview`) et non le serveur de dev : c'est le CSS
 * réellement livré (Tailwind purgé, minifié) qu'on veut mesurer.
 */
export default defineConfig({
  testDir: './e2e',
  // Les assertions portent sur des géométries stables ; un test qui échoue ici
  // signale une vraie régression, pas une lenteur — inutile de le rejouer.
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: external ? undefined : {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
