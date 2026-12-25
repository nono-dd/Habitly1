import { test, expect } from '@playwright/test';
import { ouvrir } from './app.ts';

/**
 * Toucher un rappel doit ramener à l'app.
 *
 * En PWA installée, les rappels passent par le service worker (cf.
 * hooks/useReminders) : sans gestionnaire `notificationclick` DANS ce worker, le
 * clic ne fait rien. Rien d'autre que le build de production ne peut le vérifier,
 * le service worker n'existe pas en développement.
 */
test('cliquer sur un rappel ramène la fenêtre de l’app au premier plan', async ({ page, context }) => {
  await ouvrir(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));

  const resultat = await context.serviceWorkers()[0]!.evaluate(async () => {
    // Globales du service worker, que les types DOM du projet ne connaissent pas.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sw = self as any;
    let focalisations = 0;
    let fermetures = 0;
    /* `focus()` exige un vrai geste de l'utilisateur et un navigateur sans fenêtre
       refuse d'afficher une notification : on observe donc le premier et on
       remplace la seconde. Le gestionnaire, lui, est bien celui du build. */
    sw.WindowClient.prototype.focus = async function () {
      focalisations++;
      return this;
    };
    const attentes: Promise<unknown>[] = [];
    sw.dispatchEvent(
      Object.assign(new Event('notificationclick'), {
        notification: { close: () => fermetures++ },
        waitUntil: (p: Promise<unknown>) => attentes.push(p),
      }),
    );
    await Promise.all(attentes);
    return { focalisations, fermetures };
  });

  expect(resultat).toEqual({ focalisations: 1, fermetures: 1 });
});

test('un rappel privé part espace verrouillé, sans rien révéler', async ({ page }) => {
  // Un navigateur sans fenêtre refuse d'afficher : on note ce que l'app demande.
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
    ServiceWorkerRegistration.prototype.showNotification = async (titre, options) => {
      const vues = JSON.parse(localStorage.getItem('vues') ?? '[]') as unknown[];
      localStorage.setItem('vues', JSON.stringify([...vues, { titre, corps: options?.body ?? '' }]));
    };
  });
  const vues = () => page.evaluate(() => JSON.parse(localStorage.getItem('vues') ?? '[]') as unknown[]);

  await ouvrir(page); // il est 10 h 30
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.getByRole('button', { name: 'Réglages' }).locator('visible=true').first().click();
  await page.getByRole('button', { name: 'Notes' }).click();
  await page.getByPlaceholder('Mot de passe', { exact: true }).fill('essai-local');
  await page.getByPlaceholder('Confirmer le mot de passe').fill('essai-local');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  await page.locator('main').getByRole('button', { name: 'Nouvelle habitude' }).click();
  await page.getByLabel('Que veux-tu faire ?').fill('Zorglub à 10h');
  await expect(page.getByText(/ne sont pas chiffrés/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Créer l’habitude' }).click();
  await expect(page.getByText('Zorglub')).toBeVisible();
  await expect.poll(vues).toEqual([{ titre: 'Rappel', corps: '' }]);

  // Rechargée, l'app n'a plus la clé : seul ce qui est stocké en clair peut servir.
  await page.evaluate(() => {
    localStorage.removeItem('vues');
    localStorage.removeItem('habit-tracker:notifiedReminders');
  });
  await page.reload();
  await expect.poll(vues).toEqual([{ titre: 'Rappel', corps: '' }]);

  // Déjà donné aujourd'hui : un nouveau rechargement ne le répète pas.
  await page.reload();
  await expect(page.getByText('Habitude 24')).toBeVisible();
  expect(await vues()).toHaveLength(1);
});
