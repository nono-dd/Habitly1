import { expect, test, type Page } from '@playwright/test';
import { interfaceStabilisée, ouvrir } from './app.ts';

/** On retrouve ses écrans comme on les a laissés, et rien ne se coupe net. */

const défilement = (page: Page) => page.evaluate(() => document.querySelector('main')!.scrollTop);
const défilerÀ = async (page: Page, y: number) => {
  await page.evaluate((top) => document.querySelector('main')!.scrollTo({ top }), y);
  await expect.poll(() => défilement(page)).toBe(y);
};

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ouvrir(page);
  await interfaceStabilisée(page);
});

test('au retour d’une fiche : même jour, même vue, même hauteur', async ({ page }) => {
  await page.getByRole('button', { name: 'Vue détaillée' }).click();
  const hier = page.getByRole('button', { name: /^Voir le mardi/ });
  await hier.click();
  await défilerÀ(page, 900);

  const carte = page.getByText('Habitude 5', { exact: true });
  await carte.evaluate((el) => (el.closest('[role=button]') as HTMLElement).click());
  await expect(page.getByRole('grid')).toBeVisible();
  expect(await défilement(page)).toBe(0);

  await page.goBack();
  await expect(page.getByRole('grid')).toHaveCount(0);
  await expect.poll(() => défilement(page)).toBe(900);
  await expect(hier).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Vue détaillée' })).toHaveAttribute('aria-pressed', 'true');
});

test('créer une habitude depuis un autre jour ramène à aujourd’hui, où elle se voit', async ({ page }) => {
  await page.getByRole('button', { name: /^Voir le mardi/ }).click();
  await page.locator('nav').getByRole('button', { name: 'Nouvelle habitude' }).locator('visible=true').click();
  await page.getByRole('textbox').first().fill('Zorglub');
  await page.getByRole('button', { name: /^Créer/ }).click();
  await expect(page.getByText('Revenir à aujourd’hui')).toHaveCount(0);
  await expect(page.getByText('Zorglub', { exact: true })).toBeAttached();
});

test('une feuille s’efface en descendant ; sans mouvement demandé, elle part aussitôt', async ({ page }) => {
  // Compte les feuilles déjà fermées dont l'image s'efface encore.
  const fermer = async () => {
    await page.getByText('Habitude 3', { exact: true }).evaluate((el) => (el.closest('[role=button]') as HTMLElement).click());
    await page.getByRole('button', { name: 'Mettre en pause' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const vues = await page.evaluate(async () => {
      document.querySelector('[role=dialog]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
      return document.querySelectorAll('body > [inert] [role=dialog]').length;
    });
    await expect(page.locator('[role=dialog]')).toHaveCount(0);
    await page.goBack();
    return vues;
  };
  expect(await fermer()).toBe(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await fermer()).toBe(0);
});

test('au doigt, un jour de la grille se touche même entre deux cases', async ({ page }) => {
  await page.getByText('Habitude 3', { exact: true }).evaluate((el) => (el.closest('[role=button]') as HTMLElement).click());
  const case_ = page.getByRole('gridcell').last();
  const boîte = (await case_.boundingBox())!;
  expect(boîte.width).toBeGreaterThanOrEqual(24);
  // Trois pixels sous la case : l'interstice, qui revenait autrefois à toucher à côté.
  const semaineDAvant = page.getByRole('gridcell', { name: /^lundi 10 août 2026/ });
  const b = (await semaineDAvant.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height + 1.5);
  await expect(page.getByRole('dialog')).toContainText('10 août');
});
