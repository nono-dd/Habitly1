import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Tailwind CSS v4 : configuration CSS-first via le plugin Vite,
// aucun tailwind.config.js (cf. CLAUDE.md).
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
