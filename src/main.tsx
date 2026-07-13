import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { requestPersistentStorage } from './hooks/useStorageHealth.ts';
import './index.css';

// Demandé dès le démarrage (pas seulement à l'ouverture des Réglages) : protège
// IndexedDB contre une purge automatique du navigateur.
void requestPersistentStorage();

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Élément #root introuvable dans index.html');

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
