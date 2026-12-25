/* Chargé par le service worker généré (cf. `importScripts` dans vite.config.ts) :
 * Workbox ne pose aucun gestionnaire de clic, toucher un rappel ne faisait rien.
 * Ramène la fenêtre déjà ouverte au premier plan, sinon en ouvre une. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(([ouverte]) => (ouverte ? ouverte.focus() : self.clients.openWindow('/'))),
  );
});
