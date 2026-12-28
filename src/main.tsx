import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { LaunchIntro } from './components/LaunchIntro.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { requestPersistentStorage } from './hooks/useStorageHealth.ts';
import './index.css';

// Demandé dès le démarrage (pas seulement à l'ouverture des Réglages) : protège
// IndexedDB contre une purge automatique du navigateur.
void requestPersistentStorage();

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Élément #root introuvable dans index.html');

// Absent de l'app publiée : la condition y est fausse dès la construction.
if (import.meta.env.MODE === 'demo') await (await import('./dev/demo.ts')).fillDemo();

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <LaunchIntro>
        <App />
      </LaunchIntro>
    </ErrorBoundary>
  </StrictMode>,
);
