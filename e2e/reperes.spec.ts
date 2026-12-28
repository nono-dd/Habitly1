import { expect, test, type Locator, type Page } from '@playwright/test';
import { ouvrir, ouvrirDerniersJours, ouvrirReglages } from './app.ts';

/**
 * Le repère qui glisse sur la bande de la semaine doit finir EXACTEMENT sous le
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
    await ouvrirDerniersJours(page);

    // La semaine : du dernier jour au premier.
    const jours = page.getByRole('button', { name: /^Voir le / });
    const repèreJour = page.locator('main .ring-2.ring-ink').first();
    await calé(repèreJour, jours.last());
    await jours.first().click();
    await calé(repèreJour, jours.first());

    // Un seul choix marqué à la fois, par la couleur et par un trait.
    await ouvrirReglages(page);
    const trait = (nom: string) => choisi(page, nom).locator('span[aria-hidden="true"]');
    await expect(trait('En bas')).toHaveCount(1);
    await choisi(page, 'Masquées').click();
    await expect(trait('Masquées')).toHaveCount(1);
    await expect(trait('En bas')).toHaveCount(0);
    expect(await page.evaluate(() => document.querySelector('main')!.scrollWidth)).toBeLessThanOrEqual(320);
  });
}
