import { test, expect, type Page } from '@playwright/test';
import { ouvrir, allerA, ouvrirDerniersJours, AUJOURD_HUI } from './app.ts';

/**
 * Ce qui fait de l'app une page WEB, et non l'écran de téléphone centré dans une
 * grande fenêtre : la navigation change de forme, le contenu occupe la place, et
 * l'accueil devient un tableau habitudes × jours.
 */

const barre = (page: Page) => page.locator('nav:visible');
/** Cases de jours d'une habitude réellement affichées (les plus anciennes se masquent). */
const cases = (page: Page, habitude: string) =>
  page.getByRole('button', { name: new RegExp(`^(Compléter|Modifier) ${habitude}, `) }).locator('visible=true');

for (const { width, height, jours, navigation } of [
  { width: 820, height: 1180, jours: 7, navigation: 92 },
  { width: 1280, height: 720, jours: 7, navigation: 232 },
  { width: 1440, height: 900, jours: 14, navigation: 232 },
  { width: 1920, height: 1080, jours: 21, navigation: 232 },
]) {
  test(`${width} px : le contenu occupe la largeur, ${jours} jours visibles`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await ouvrir(page);

    expect(Math.round((await barre(page).boundingBox())!.width)).toBe(navigation);
    await ouvrirDerniersJours(page);
    await expect(cases(page, 'Habitude 1')).toHaveCount(jours);

    for (const onglet of ['Aujourd’hui', 'Stats', 'Réussites', 'Activité']) {
      if (onglet !== 'Aujourd’hui') await allerA(page, onglet);
      await expect(page.getByText('Chargement…')).toHaveCount(0);
      // Part de `<main>` couverte, du bord gauche au bord droit du contenu.
      const part = await page.evaluate(() => {
        const main = document.querySelector('main')!;
        const blocs = [...main.querySelectorAll('.bg-surface')].map((e) => e.getBoundingClientRect());
        const large = Math.max(...blocs.map((r) => r.right)) - Math.min(...blocs.map((r) => r.left));
        return large / main.clientWidth;
      });
      expect(part, `${onglet} : contenu trop étroit`).toBeGreaterThan(0.85);
    }
  });
}

test('une case du tableau corrige ce jour-là, sans toucher à aujourd’hui', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ouvrir(page);
  await ouvrirDerniersJours(page);

  // Habitude 3 : faite tous les jours depuis onze jours, sauf aujourd'hui.
  const hier = page.getByRole('button', { name: 'Modifier Habitude 3, mardi 11 août : Fait' });
  await hier.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Pas fait' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('button', { name: /^Compléter Habitude 3, mardi 11 août/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compléter Habitude 3, mercredi 12 août : À faire' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Modifier Habitude 3, lundi 10 août : Fait' })).toBeVisible();
});

test('un jour choisi dans le tableau reste affiché quand la fenêtre rétrécit', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ouvrir(page);
  await ouvrirDerniersJours(page);
  await page.getByRole('button', { name: /^Voir le samedi 1 août/ }).click();
  await expect(page.getByText('Revenir à aujourd’hui')).toBeVisible();

  // Sept jours seulement tiennent ici : le 1er août n'y est plus, le retour si.
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.getByText('Habitude 24').first()).toBeAttached();
  await page.getByText('Revenir à aujourd’hui').click();
  await expect(page.getByRole('button', { name: /^Voir le mercredi 12 août/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('une ligne du tableau se déplace à la souris', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ouvrir(page);
  await ouvrirDerniersJours(page);
  const ligne = (nom: string) => page.getByRole('button', { name: new RegExp(`^${nom} Tous les jours`) });
  // Les deux premières, déjà faites, sont rangées en bas : on déplace parmi les autres.
  const depart = (await ligne('Habitude 3').boundingBox())!;
  const cible = (await ligne('Habitude 5').boundingBox())!;

  await page.mouse.move(depart.x + 10, depart.y + 8);
  await page.mouse.down();
  await page.mouse.move(cible.x + 10, cible.y + 14, { steps: 12 });
  await page.mouse.up();

  await expect
    .poll(async () => (await ligne('Habitude 3').boundingBox())!.y)
    .toBeGreaterThan((await ligne('Habitude 4').boundingBox())!.y);
});

test('l’en-tête et les jours restent visibles pendant le défilement', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ouvrir(page);
  await ouvrirDerniersJours(page);
  await page.evaluate(() => {
    const main = document.querySelector('main')!;
    main.scrollTop = main.scrollHeight;
  });
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
  await expect(
    page.getByRole('button', { name: new RegExp(`^Voir le mercredi ${Number(AUJOURD_HUI.slice(-2))} août`) }),
  ).toBeInViewport();
});
