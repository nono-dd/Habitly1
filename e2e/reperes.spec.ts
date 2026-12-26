import { expect, test, type Locator, type Page } from '@playwright/test';
import { ouvrir } from './app.ts';

/**
 * Le repère qui glisse (sélecteurs, bande de la semaine) doit finir EXACTEMENT sous le
 * choix : décalé, il désignerait une option et en mettrait une autre en gras.
 */
async function calé(repère: Locator, choix: Locator) {
  await expect(async () => {
    const [a, b] = await Promise.all([repère.boundingBox(), choix.boundingBox()]);
    expect(Math.abs(a!.x - b!.x)).toBeLessThan(1);
    expect(Math.abs(a!.width - b!.width)).toBeLessThan(1);
  }).toPass({ timeout: 2000 });
}

const choisi = (page: Page, nom: string) => page.locator('main').getByRole('button', { name: nom, exact: true });

for (const réduit of [false, true]) {
  test(`le repère suit le choix, même étroit${réduit ? ', sans mouvement' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.emulateMedia({ reducedMotion: réduit ? 'reduce' : 'no-preference' });
    await ouvrir(page);

    // La semaine : du dernier jour au premier.
    const jours = page.getByRole('button', { name: /^Voir le / });
    const repèreJour = page.locator('main .ring-2.ring-ink').first();
    await calé(repèreJour, jours.last());
    await jours.first().click();
    await calé(repèreJour, jours.first());

    // Des libellés de largeurs très différentes.
    await page.getByRole('button', { name: 'Réglages' }).click();
    const repère = page.locator('main span.bg-ink[aria-hidden="true"]').first();
    await calé(repère, choisi(page, 'Automatique'));
    await choisi(page, 'Clair').click();
    await calé(repère, choisi(page, 'Clair'));
    expect(await page.evaluate(() => document.querySelector('main')!.scrollWidth)).toBeLessThanOrEqual(320);
  });
}
