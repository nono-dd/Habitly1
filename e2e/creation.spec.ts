import { test, expect, type Locator } from '@playwright/test';
import { ouvrir } from './app.ts';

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
    await page.getByRole('navigation').getByRole('button',{name:'Créer'}).click();
    await page.getByRole('button',{name:'Une habitude',exact:true}).click();

    const champ = page.getByLabel('Que veux-tu faire ?');
    await expect(champ).toBeFocused();
    await champ.fill('Courir 5 km mardi et jeudi');
    await expect(page.getByRole('button', { name: 'Objectif 5 km' })).toBeVisible();
    await page.getByRole('button', { name: 'Rythme Mar · Jeu' }).click();
    await expect(page.getByRole('button', { name: 'Mardi', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Lundi', exact: true })).toHaveAttribute('aria-pressed', 'false');

    // Rien ne déborde, et le bouton de création reste sous les yeux.
    expect(await page.evaluate(() => {
      const main = document.querySelector('main')!;
      return main.scrollWidth - main.clientWidth;
    })).toBe(0);
    const creer = page.getByRole('button', { name: 'Créer l’habitude' });
    await expect(creer).toBeInViewport();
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
  await page.getByLabel('Que veux-tu faire ?').fill('Boire plus d’eau');
  await page.getByRole('button', { name: 'Objectif 2 L' }).click();
  await page.getByRole('button', { name: 'Diminuer' }).click();
  await expect(page.getByRole('button', { name: 'Objectif 1,5 L' })).toBeVisible();
  await page.getByRole('button', { name: 'Créer l’habitude' }).click();
  await expect(page.getByText('0 / 1,5 L').locator('visible=true').first()).toBeVisible();
});

test('« 3 fois par semaine » : créée, cochée, et comptée sur la semaine', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('navigation').getByRole('button',{name:'Créer'}).click();
    await page.getByRole('button',{name:'Une habitude',exact:true}).click();
  await page.getByLabel('Que veux-tu faire ?').fill('Nager 3 fois par semaine');
  await expect(page.getByRole('button', { name: 'Rythme 3 fois par semaine' })).toBeVisible();
  await page.getByRole('button', { name: 'Créer l’habitude' }).click();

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
    await page.getByRole('navigation').getByRole('button',{name:'Créer'}).click();
    await page.getByRole('button',{name:'Un objectif',exact:true}).click();

    const champ = page.getByLabel('Que veux-tu atteindre ?');
    await expect(champ).toBeFocused();
    await champ.fill('Perdre 5 kg en 6 mois');
    // Un oubli mène au champ, sans le laisser caché derrière la barre du bas.
    await champ.press('Enter');
    await expect(page.getByLabel('Tu pars de')).toBeFocused();
    const position = async (cible: Locator) => {
      const b = (await cible.boundingBox())!;
      return { haut: b.y, bas: b.y + b.height };
    };
    expect((await position(page.getByLabel('Tu pars de'))).bas).toBeLessThan(
      (await position(page.getByRole('button', { name: 'Créer l’objectif' }))).haut,
    );
    await page.getByLabel('Tu pars de').fill('80');
    await expect(page.getByLabel('Tu vises')).toHaveValue('75');
    await expect(page.getByRole('button', { name: 'Échéance 12 février 2027' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mesure De 80 à 75 kg' })).toBeVisible();

    expect(await page.evaluate(() => {
      const main = document.querySelector('main')!;
      return main.scrollWidth - main.clientWidth;
    })).toBe(0);
    const creer = page.getByRole('button', { name: 'Créer l’objectif' });
    await expect(creer).toBeInViewport();
    await creer.click();

    await expect(page.getByRole('heading', { name: 'Perdre 5 kg' })).toBeVisible();
    await expect(page.getByText('184 jours restants')).toBeVisible();
  });
}

test('les étapes saisies à la création attendent dans l’objectif', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('button', { name: 'Objectifs' }).locator('visible=true').first().click();
  await page.getByRole('navigation').getByRole('button',{name:'Créer'}).click();
    await page.getByRole('button',{name:'Un objectif',exact:true}).click();
  await page.getByLabel('Que veux-tu atteindre ?').fill('Courir un semi-marathon en mai');
  await page.getByRole('button', { name: 'Mesure Des étapes' }).click();
  await page.getByLabel('Étape 1', { exact: true }).fill('Courir 10 km');
  await page.getByLabel('Étape 2', { exact: true }).fill('Courir 15 km');
  await page.getByRole('button', { name: 'Créer l’objectif' }).click();

  await page.getByRole('heading', { name: 'Courir un semi-marathon' }).click();
  await page.getByRole('button', { name: 'Marquer fait : Courir 10 km' }).click();
  await expect(page.getByText('50 %', { exact: true })).toBeVisible();
  await expect(page.getByText('Prochaine étape : Courir 15 km')).toBeVisible();
});
