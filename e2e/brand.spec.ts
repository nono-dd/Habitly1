import { expect, test } from '@playwright/test';
import { ouvrir, ouvrirCreation } from './app.ts';

/* Un seul thème, clair : un appareil réglé en sombre doit donner exactement la même
   chose. Aucun accès à la base réelle : ouvrir amorce un contexte Playwright isolé. */
for (const appareil of ['light', 'dark'] as const) {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
    test(`appareil ${appareil}, ${viewport.width}px : création et validation ont des rôles distincts`, async ({ page }, info) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: appareil, reducedMotion: 'reduce' });
      await ouvrir(page);

      await expect(page).toHaveTitle('Hability');
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(235, 239, 255)');
      const nav = page.getByRole('navigation');
      const creation = nav.getByRole('button', { name: 'Créer' });
      await expect(creation).toHaveCSS('background-color', 'rgb(10, 18, 64)');
      await expect(creation).toHaveCSS('color', 'rgb(255, 255, 255)');
      if (viewport.width >= 768) {
        const logo = nav.getByRole('img', { name: 'Hability' });
        await expect(logo).toBeVisible();
        await expect(nav).toHaveCSS('background-color', 'rgb(27, 61, 242)');
      }

      await page.screenshot({ path: info.outputPath('accueil.png') });
      await ouvrirCreation(page, 'Une habitude');
      await page.getByLabel('Décris ton habitude').fill('Lire 20 pages chaque jour');
      const valider = page.getByRole('button', { name: 'Enregistrer' });
      await expect(valider).toHaveCSS('background-color', 'rgb(27, 61, 242)');
      await expect(valider).toHaveCSS('color', 'rgb(255, 255, 255)');
      // Sur téléphone, il ferme le formulaire ; sur grand écran, il reste sous les yeux.
      if (viewport.width >= 768) await expect(valider).toBeInViewport();
    });
  }
}
