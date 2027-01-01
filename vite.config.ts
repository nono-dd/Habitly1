/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// Tailwind CSS v4 : configuration CSS-first via le plugin Vite,
// aucun tailwind.config.js (cf. CLAUDE.md).
// `PORT` (posée par l'outil de prévisualisation) prime sur les défauts de Vite
// (5173/4173) pour permettre plusieurs instances en parallèle.
const envPort = Number(process.env.PORT) || undefined;

export default defineConfig(({ mode }) => ({
  // Chaque mode réécrit ce cache : partagé, la démonstration casserait un `npm run dev` ouvert.
  ...(mode === 'demo' ? { cacheDir: 'node_modules/.vite-demo' } : {}),
  server: { port: envPort },
  preview: { port: envPort },
  test: {
    // `.claude/` peut héberger des worktrees temporaires (copies du repo) :
    // sans cette exclusion, leurs tests seraient exécutés en double.
    // `e2e/` appartient à Playwright (vrai navigateur) : Vitest y verrait des
    // `*.spec.ts` à lui et échouerait sur des imports @playwright/test.
    exclude: [...configDefaults.exclude, '**/.claude/**', 'e2e/**'],
  },
  plugins: [
    react(),
    tailwindcss(),
    // L'app Windows embarque ses fichiers : un service worker y garderait une ancienne version.
    ...(mode === 'windows' ? [] : [VitePWA({
      // Pas de prise de contrôle forcée : une version attend la fermeture de
      // TOUS les onglets/fenêtres existants, y compris ceux avec une saisie.
      // Le prochain démarrage utilise le nouveau cache, sans rechargement imposé.
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Hability',
        short_name: 'Hability',
        description: 'Développe tes habitudes et avance vers tes objectifs personnels.',
        lang: 'fr',
        theme_color: '#1B3DF2',
        background_color: '#1B3DF2',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Appui long sur l'icône installée (Android/desktop). `?action=new` est
        // consommé au démarrage par App.tsx (ouvre directement le formulaire).
        shortcuts: [
          {
            name: 'Nouvelle habitude',
            short_name: 'Nouvelle',
            description: 'Créer une habitude',
            url: '/?action=new',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        skipWaiting: false,
        clientsClaim: true,
        // Clic sur un rappel (cf. public/notification-click.js).
        importScripts: ['notification-click.js'],
        // `woff2` ajouté aux motifs par défaut (js/css/html/ico/png/svg) : sans
        // lui, les polices auto-hébergées ne seraient pas préchargées et l'app
        // s'ouvrirait sans typographie hors ligne — précisément ce qu'on venait
        // de corriger en quittant le CDN.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Plus aucune stratégie de cache d'exécution : il n'y a plus de requête
        // réseau du tout (pas d'API — tout vit dans IndexedDB, cf. CLAUDE.md —
        // et les polices sont désormais servies par l'app elle-même).
      },
    })]),
  ],
}));
