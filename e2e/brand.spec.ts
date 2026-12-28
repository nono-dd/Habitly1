import { expect, test } from '@playwright/test';
import { ouvrir } from './app.ts';

// Les contrôles réutilisent les mêmes rôles en clair et sombre. Aucun accès à
// la base réelle : ouvrir amorce un contexte Playwright isolé, comme les autres tests.
for (const theme of ['light', 'dark'] as const) {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 720 }]) {
    test(`${theme}, ${viewport.width}px : création et validation ont des rôles distincts`, async ({ page }, info) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await ouvrir(page);

      await expect(page).toHaveTitle('Hability');
      await expect(page.locator('body')).toHaveCSS('background-color', theme === 'light' ? 'rgb(235, 239, 255)' : 'rgb(10, 18, 64)');
      const nav = page.getByRole('navigation');
      const creation = nav.getByRole('button', { name: 'Créer' });
      await expect(creation).toHaveCSS('background-color', 'rgb(255, 224, 51)');
      await expect(creation).toHaveCSS('color', 'rgb(10, 18, 64)');
      if (viewport.width >= 768) {
        const logo = nav.getByRole('img', { name: 'Hability' });
        await expect(logo).toBeVisible();
        await expect(logo).toHaveJSProperty('complete', true);
        expect(await logo.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
        await expect(nav).toHaveCSS('background-color', 'rgb(27, 61, 242)');
        await expect(creation).toHaveCSS('border-top-color', 'rgb(255, 224, 51)');
      }

      await page.screenshot({ path: info.outputPath('accueil.png') });
      await creation.click();
      await page.getByRole('button',{name:'Une habitude',exact:true}).click();
      await page.getByLabel('Que veux-tu faire ?').fill('Lire 20 pages chaque jour');
      const valider = page.getByRole('button', { name: 'Créer l’habitude' });
      await expect(valider).toHaveCSS('background-color', 'rgb(27, 61, 242)');
      await expect(valider).toHaveCSS('color', 'rgb(255, 255, 255)');
      await expect(valider).toBeInViewport();
    });
  }
}
