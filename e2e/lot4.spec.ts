import { test, expect, type Page } from '@playwright/test';
import { ouvrir, allerA } from './app.ts';

/** Fiche d'habitude, notes, place des faites et copies, contre la vraie base. */
const cliquer = (page: Page, nom: string | RegExp) =>
  page.getByRole('button', { name: nom }).locator('visible=true').first().click();

test('une note sur un jour non fait se garde, sans le cocher ; la fiche coche', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await ouvrir(page);
  await page.getByText('Habitude 3', { exact: true }).first().click();
  const carte = page.getByRole('button', { name: /^Aujourd’hui/ }).locator('visible=true').first();
  await expect(carte).toContainText('Pas encore fait');
  await cliquer(page, 'Ajouter une note');
  await page.getByLabel('Note du jour').fill('Malade');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Malade', { exact: true }).locator('visible=true')).toHaveCount(1);
  await expect(carte).toContainText('Pas encore fait');
  await carte.click();
  await expect(carte).toContainText('Décocher');
  await page.reload();
  await page.getByText('Habitude 3', { exact: true }).first().click();
  await expect(carte).toContainText('Décocher');
  await expect(page.getByText('Malade', { exact: true }).locator('visible=true')).toHaveCount(1);
});

test('habitudes faites masquées : elles s’effacent, restent comptées et se retrouvent', async ({ page }) => {
  await ouvrir(page);
  await cliquer(page, 'Réglages');
  await cliquer(page, 'Masquées');
  await allerA(page, 'Aujourd’hui');
  const première = page.getByRole('button', { name: 'Décocher · Habitude 1', exact: true });
  await expect(première).toHaveCount(0);
  await expect(page.getByText('2 sur 24', { exact: true })).toBeVisible();
  await cliquer(page, 'Afficher les 2 habitudes faites');
  await expect(première.first()).toBeVisible();
  await expect(page.getByText('2 sur 24', { exact: true })).toBeVisible();
  await page.reload();
  await expect(première).toHaveCount(0);
});

test('la copie du jour se fait seule, et ramène ce qu’on a supprimé', async ({ page }) => {
  await ouvrir(page);
  await cliquer(page, 'Réglages');
  await cliquer(page, /^Revenir à la copie/);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revenir' }).click();
  await expect(page.getByText(/^Copie remise en place : 24 habitudes/)).toBeVisible();
  await cliquer(page, 'Réglages');
  await expect(page.getByText(/Avant un remplacement/)).toBeVisible();
});
