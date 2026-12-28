import { test, expect, type Locator } from '@playwright/test';
import { ouvrir, ouvrirCreation } from './app.ts';

/**
 * Créer une habitude en une phrase, du bouton « + » à l'accueil, sur chaque
 * mise en page : c'est le premier geste demandé à tout nouvel utilisateur.
 */
for (const { nom, width, height } of [
  { nom: 'petit téléphone', width: 360, height: 640 },
  { nom: 'tablette', width: 820, height: 1180 },
  { nom: 'ordinateur', width: 1440, height: 900 },
]) {
  test(`${nom} : une phrase suffit pour créer une habitude`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await ouvrir(page);
    await ouvrirCreation(page, 'Une habitude');

    const champ = page.getByLabel('Décris ton habitude');
    await expect(champ).toBeFocused();
    await champ.fill('Courir 5 km mardi et jeudi');
    await expect(page.getByText('Elle s’appellera « Courir ».')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Quantité' })).toHaveValue('5');
    await expect(page.getByRole('button', { name: 'Mardi', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Lundi', exact: true })).toHaveAttribute('aria-pressed', 'false');

    // Rien ne déborde. Sur téléphone, le bouton ferme le formulaire ; sur grand écran,
    // il reste sous les yeux.
    expect(await page.evaluate(() => {
      const main = document.querySelector('main')!;
      return main.scrollWidth - main.clientWidth;
    })).toBe(0);
    const creer = page.getByRole('button', { name: 'Enregistrer' });
    if (width >= 768) await expect(creer).toBeInViewport();
    await creer.click();

    await expect(page.getByRole('status').filter({ hasText: 'est ajoutée' })).toContainText('« Courir » est ajoutée. Première fois jeudi.');
    // Prévue le mardi et le jeudi : absente de ce mercredi, elle est bien en base.
    const enBase = await page.evaluate(
      () =>
        new Promise<{ name: string; frequency: unknown; tracking: unknown }[]>((res, rej) => {
          const r = indexedDB.open('habit-tracker');
          r.onerror = () => rej(r.error);
          r.onsuccess = () => {
            const q = r.result.transaction('habits').objectStore('habits').getAll();
            q.onsuccess = () => res(q.result);
          };
        }),
    );
    expect(enBase.find((h) => h.name === 'Courir')).toMatchObject({
      frequency: { type: 'SPECIFIC_DAYS', days: [2, 4] },
      tracking: { type: 'QUANTITY', unit: 'km', target: 5, inputMode: 'manual' },
    });
  });
}

test('l’eau se compte en litres sans le dire, et s’ajuste d’un geste', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await ouvrir(page);
  await page.getByRole('navigation').getByRole('button',{name:'Créer'}).click();
    await page.getByRole('button',{name:'Une habitude',exact:true}).click();
  await page.getByLabel('Décris ton habitude').fill('Boire plus d’eau');
  const quantité = page.getByRole('textbox', { name: 'Quantité' });
  await expect(quantité).toHaveValue('2');
  await expect(page.getByLabel('Unité')).toHaveValue('L');
  await quantité.fill('1,5');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('button', { name: 'Boire plus d’eau 0/1,5 L · À faire' })).toBeVisible();
});

test('« 3 fois par semaine » : créée, cochée, et comptée sur la semaine', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('navigation').getByRole('button',{name:'Créer'}).click();
    await page.getByRole('button',{name:'Une habitude',exact:true}).click();
  await page.getByLabel('Décris ton habitude').fill('Nager 3 fois par semaine');
  await expect(page.getByRole('textbox', { name: /^Jours par semaine/ })).toHaveValue('3');
  await page.getByRole('button', { name: 'Enregistrer' }).click();

  await expect(page.getByText('0/2 jours cette semaine')).toBeVisible();
  await page.getByRole('button', { name: 'Cocher · Nager', exact: true }).click();
  await expect(page.getByText('1/2 jours cette semaine')).toBeVisible();
});

for (const { nom, width, height } of [
  { nom: 'petit téléphone', width: 360, height: 640 },
  { nom: 'tablette', width: 820, height: 1180 },
  { nom: 'ordinateur', width: 1440, height: 900 },
]) {
  test(`${nom} : une phrase suffit pour créer un objectif`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await ouvrir(page);
    await page.getByRole('button', { name: 'Objectifs' }).locator('visible=true').first().click();
    await ouvrirCreation(page, 'Un objectif');

    const champ = page.getByLabel('Nom de l’objectif');
    await expect(champ).toBeFocused();
    await champ.fill('Perdre 5 kg en 6 mois');
    await champ.press('Enter');
    // Un oubli mène au champ, sans le laisser caché derrière la barre du bas.
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByLabel('Valeur de départ')).toBeFocused();
    const position = async (cible: Locator) => {
      const b = (await cible.boundingBox())!;
      return { haut: b.y, bas: b.y + b.height };
    };
    expect((await position(page.getByLabel('Valeur de départ'))).bas).toBeLessThan(
      (await position(page.getByRole('button', { name: 'Enregistrer' }))).haut,
    );
    await page.getByLabel('Valeur de départ').fill('80');
    await expect(page.getByLabel('Cible', { exact: true })).toHaveValue('75');
    await expect(page.getByLabel('Échéance')).toHaveValue('2027-02-12');

    expect(await page.evaluate(() => {
      const main = document.querySelector('main')!;
      return main.scrollWidth - main.clientWidth;
    })).toBe(0);
    const creer = page.getByRole('button', { name: 'Enregistrer' });
    if (width >= 768) await expect(creer).toBeInViewport();
    await creer.click();

    await expect(page.getByRole('button', { name: /^Perdre 5 kg.*Jusqu’au 12 février 2027/ })).toBeVisible();
  });
}

test('les étapes saisies à la création attendent dans l’objectif', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: 'Objectifs' }).locator('visible=true').first().click();
  await page.getByRole('navigation').getByRole('button',{name:'Créer'}).click();
    await page.getByRole('button',{name:'Un objectif',exact:true}).click();
  await page.getByLabel('Nom de l’objectif').fill('Courir un semi-marathon en mai');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Étape 1', { exact: true }).fill('Courir 10 km');
  await page.getByLabel('Étape 2', { exact: true }).fill('Courir 15 km');
  await page.getByRole('button', { name: 'Enregistrer' }).click();

  await page.getByRole('button', { name: /^Courir un semi-marathon/ }).click();
  await page.getByRole('checkbox', { name: 'Courir 10 km' }).click();
  await expect(page.getByRole('checkbox', { name: 'Courir 10 km' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Courir 15 km' })).not.toBeChecked();
  await expect(page.getByText('Encore 1 étape').locator('visible=true').first()).toBeVisible();
});

test('l’app entièrement chargée, le formulaire est prêt à écrire', async ({ page }) => {
  await ouvrir(page);
  // Tous les écrans préparés : le menu se ferme et le formulaire s'ouvre d'un même geste.
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);
  await ouvrirCreation(page, 'Une habitude');
  await expect(page.getByLabel('Décris ton habitude')).toBeFocused();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await ouvrirCreation(page, 'Un objectif');
  await expect(page.getByLabel('Nom de l’objectif')).toBeFocused();
});
