import { test, expect } from '@playwright/test';
import { ouvrir } from './app.ts';

/**
 * Passer un jour et mettre en pause, contre la vraie base : l'effet attendu est sur
 * la série, qui n'est jamais stockée — elle doit survivre à un rechargement.
 */
test('passer un jour manqué répare la série, et le choix survit au rechargement', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ouvrir(page);
  await page.getByRole('button', { name: 'Gérer', exact: true }).click();
  // Habitude 3 : onze jours de suite jusqu'à hier. On crée un manque avant que la série ait gagné un gel.
  const cas = (etat: string) =>
    page.getByRole('button', { name: new RegExp(`Habitude 3, mercredi 5 août : ${etat}$`) });
  const feuille = page.getByRole('dialog');

  await cas('Fait').click();
  await expect(feuille.getByText('Série : 11 jours.')).toBeVisible();
  await feuille.getByRole('button', { name: 'Pas fait' }).click();
  await expect(feuille.getByText(/Manqué.*Série : 6 jours/)).toBeVisible();
  await feuille.getByRole('button', { name: 'Passer ce jour' }).click();
  await expect(feuille.getByText(/Passé.*Série : 10 jours/)).toBeVisible();
  await feuille.getByRole('button', { name: 'Fermer' }).click();

  await page.reload();
  await page.getByRole('button', { name: 'Gérer', exact: true }).click();
  await expect(cas('Passé')).toBeVisible();
});

test('une habitude en pause sort du décompte du jour, puis revient', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await ouvrir(page);
  await page.getByRole('button', { name: 'Gérer', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Voir le mercredi 12 août, 2 sur 24/ })).toBeVisible();

  await page.getByRole('button', { name: /^Habitude 3 11 jours/ }).click();
  await page.getByRole('button', { name: 'Mettre en pause' }).click();
  await page.getByRole('button', { name: /^Une semaine/ }).click();
  await expect(page.locator('main').getByText(/Reprise le mercredi 19 août/)).toBeVisible();

  await page.getByRole('button', { name: /Retour/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Gérer mes habitudes' })).toBeVisible();
  await expect(page.getByText('En pause, reprise le 19 août')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Voir le mercredi 12 août, 2 sur 23/ })).toBeVisible();

  await page.getByRole('button', { name: 'Reprendre : Habitude 3', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Valider : Habitude 3', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Voir le mercredi 12 août, 2 sur 24/ })).toBeVisible();
});
