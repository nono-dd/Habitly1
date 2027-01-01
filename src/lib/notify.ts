import { desktopNotify, isDesktop } from './desktop.ts';

/** Les notifications peuvent-elles partir ? Sur Windows, c'est le système qui décide. */
export const canNotify = (): boolean =>
  isDesktop || (typeof Notification !== 'undefined' && Notification.permission === 'granted');

/** À appeler depuis un geste utilisateur (activation d'un rappel dans le
 *  formulaire). Renvoie true si les notifications sont permises. */
export async function requestReminderPermission(): Promise<boolean> {
  if (canNotify()) return true;
  if (typeof Notification === 'undefined' || Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

/** Affiche une notification. Dans une PWA installée (Android notamment),
 *  `new Notification()` lève « Illegal constructor » : quand un service worker
 *  est enregistré (build de prod via vite-plugin-pwa), on passe par lui ;
 *  sinon (dev, desktop sans SW) le constructeur direct reste valable. */
export async function showNotification(title: string, options: NotificationOptions): Promise<void> {
  if (isDesktop) return desktopNotify(title, options.body);
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration) await registration.showNotification(title, options);
  else new Notification(title, options);
}
