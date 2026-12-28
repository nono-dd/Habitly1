import { test, expect } from '@playwright/test';
import { HABITUDES, ouvrir } from './app.ts';

for (const width of [320, 1280]) {
  test(`Retours secondaires et sélection persistante à ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await ouvrir(page);
    const button = (name: string) => page.getByRole('button', { name, exact: true }).locator('visible=true').first();
    const main = page.locator('main');
    await button('Gérer').click();
    await expect(main.getByRole('heading', { name: 'Mes habitudes', level: 1 })).toBeVisible();
    // Par le nom : au centre d'une ligne du tableau se trouve la case à cocher.
    await main.getByText('Habitude 3', { exact: true }).locator('visible=true').first().click();
    await expect(main.getByRole('heading', { name: 'Habitude 3' })).toBeVisible();
    await main.getByRole('button', { name: 'Retour' }).locator('visible=true').first().click();
    await expect(main.getByRole('heading', { name: 'Mes habitudes', level: 1 })).toBeVisible();
    await main.getByRole('button', { name: 'Retour' }).locator('visible=true').first().click();
    await expect(main.getByRole('heading', { name: /Bonjour/ })).toBeVisible();

    await button('Menu personnel').click();
    await button('Espace privé').click();
    await expect(main.getByRole('heading', { name: 'Espace privé' })).toBeVisible();
    await page.waitForFunction(() => history.state?.appNav === 1);
    await page.goBack();
    await expect(main.getByRole('heading', { name: /Bonjour/ })).toBeVisible();

    await page.getByRole('navigation').getByRole('button', { name: 'Progression', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Progression' })).toBeVisible();
    const period = main.getByRole('button', { name: '90 jours', exact: true });
    await period.click();
    await expect(period).toHaveAttribute('aria-pressed', 'true');
    await main.getByRole('button', { name: 'Réussites', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Réussites' })).toBeVisible();
    await main.getByRole('button', { name: 'Retour' }).locator('visible=true').first().click();
    await expect(period).toHaveAttribute('aria-pressed', 'true');
    await main.getByRole('button', { name: 'Activité', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Activité' })).toBeVisible();
    await main.getByRole('button', { name: 'Retour' }).locator('visible=true').first().click();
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
  await expect(page.getByText(/Certaines données historiques sont incomplètes et ont été exclues/)).toBeVisible();
  // L'habitude au passé inconnu n'affiche aucun pourcentage inventé.
  await expect(page.getByRole('button', { name: /^Ancien historique incomplet.*\d %/ })).toHaveCount(0);
});
