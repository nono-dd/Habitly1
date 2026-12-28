import { test, expect, type Page } from '@playwright/test';
import { ouvrir, allerA, ouvrirReglages } from './app.ts';

/** Fiche d'habitude, notes, place des faites et copies, contre la vraie base. */
const cliquer = (page: Page, nom: string | RegExp) =>
  page.getByRole('button', { name: nom }).locator('visible=true').first().click();

test('une note sur un jour non fait se garde, sans le cocher ; cocher la garde', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await ouvrir(page);
  const feuille = page.getByRole('dialog', { name: 'Habitude 3' });
  const note = feuille.getByLabel(/^Note du jour/);
  await cliquer(page, /^Habitude 3 À faire/);
  await note.fill('Malade');
  await page.keyboard.press('Escape');
  await expect(feuille).toHaveCount(0);
  // La note seule ne coche pas.
  await expect(page.getByRole('button', { name: 'Cocher · Habitude 3', exact: true })).toBeVisible();
  await cliquer(page, 'Cocher · Habitude 3');
  await expect(page.getByRole('button', { name: 'Décocher · Habitude 3', exact: true })).toBeVisible();
  await page.reload();
  await cliquer(page, /^Habitude 3$/);
  await expect(note).toHaveValue('Malade');
  await expect(feuille.getByRole('button', { name: 'Fait', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await feuille.getByRole('button', { name: 'Fiche et paramètres de l’habitude' }).click();
  await cliquer(page, 'Voir le calendrier');
  await expect(page.getByText('Malade', { exact: true }).locator('visible=true').first()).toBeVisible();
});

test('habitudes faites masquées : elles s’effacent, restent comptées et se retrouvent', async ({ page }) => {
  await ouvrir(page);
  await ouvrirReglages(page);
  await cliquer(page, 'Masquées');
  await allerA(page, 'Aujourd’hui');
  const première = page.getByRole('button', { name: 'Décocher · Habitude 1', exact: true });
  await expect(première).toHaveCount(0);
  await expect(page.getByText('2 réalisées sur 24', { exact: true })).toBeVisible();
  await cliquer(page, 'Afficher les 2 habitudes faites');
  await expect(première.first()).toBeVisible();
  await expect(page.getByText('2 réalisées sur 24', { exact: true })).toBeVisible();
  await page.reload();
  await expect(première).toHaveCount(0);
});

test('la copie du jour se fait seule, et ramène ce qu’on a supprimé', async ({ page }) => {
  await ouvrir(page);
  await ouvrirReglages(page);
  await cliquer(page, /^Revenir à la copie/);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revenir' }).click();
  await expect(page.getByText(/^Copie remise en place : 24 habitudes/)).toBeVisible();
  await ouvrirReglages(page);
  await expect(page.getByText(/Avant un remplacement/)).toBeVisible();
});
