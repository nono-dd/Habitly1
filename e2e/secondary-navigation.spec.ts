import { test, expect } from '@playwright/test';
import { HABITUDES, ouvrir } from './app.ts';

for (const width of [320, 1280]) {
  test(`Retours secondaires et sélection persistante à ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await ouvrir(page);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const main = page.locator('main');
    await button('Gérer').click();
    await expect(main.getByRole('heading', { name: 'Gérer mes habitudes' })).toBeVisible();
    await main.getByRole('button', { name: /^Habitude 3/ }).first().click();
    await expect(main.getByRole('heading', { name: 'Habitude 3' })).toBeVisible();
    await button('Retour').click();
    await expect(main.getByRole('heading', { name: 'Gérer mes habitudes' })).toBeVisible();
    await button('Retour').click();
    await expect(main.getByRole('heading', { name: /Bonjour/ })).toBeVisible();

    await button('Menu personnel').click();
    await button('Espace privé').click();
    await expect(main.getByRole('heading', { name: 'Espace privé' })).toBeVisible();
    await page.waitForFunction(() => history.state?.appNav === 1);
    await page.goBack();
    await expect(main.getByRole('heading', { name: /Bonjour/ })).toBeVisible();

    await page.getByRole('navigation').getByRole('button', { name: 'Progression', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Statistiques' })).toBeVisible();
    const period = main.getByRole('button', { name: '90 j', exact: true });
    await period.click();
    await expect(period).toHaveAttribute('aria-pressed', 'true');
    await main.getByRole('button', { name: 'Réussites', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Réussites' })).toBeVisible();
    await button('Retour').click();
    await expect(period).toHaveAttribute('aria-pressed', 'true');
    await main.getByRole('button', { name: 'Activité', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Activité' })).toBeVisible();
    await button('Retour').click();
    await expect(period).toHaveAttribute('aria-pressed', 'true');
    expect(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}

test('Progression ne dessine pas un taux zéro si l’historique est inconnu', async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(async (model) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('habit-tracker');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction('habits', 'readwrite');
    tx.objectStore('habits').put({ ...model, id: 'legacy-unknown', name: 'Ancien historique incomplet', archived: true });
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
    db.close();
  }, HABITUDES[0]!);
  // Écriture brute de fixture : Dexie n'observe pas une mutation IDB externe.
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Progression', exact: true }).click();
  const row = page.getByText('Ancien historique incomplet', { exact: true }).locator('xpath=../..');
  await expect(row).toContainText('Données incomplètes');
  await expect(row.getByRole('progressbar')).toHaveCount(0);
});
