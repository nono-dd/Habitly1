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

export default defineConfig({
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
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Suivi d’habitudes',
        short_name: 'Habitudes',
        description: 'Suivi d’habitudes personnel avec séries et badges.',
        lang: 'fr',
        theme_color: '#0B0D11',
        background_color: '#0B0D11',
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
        // Pas d'API réseau côté app (tout vit dans IndexedDB, cf. CLAUDE.md) : seules
        // les polices Google externes ont besoin d'une stratégie de cache dédiée.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-stylesheets' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
