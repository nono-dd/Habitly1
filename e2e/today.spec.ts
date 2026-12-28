import { test, expect } from '@playwright/test';
import { ouvrir } from './app.ts';

for (const width of [320, 1280]) {
  test('Tâche ponctuelle, historique et espace privé à ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await ouvrir(page);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Ajouter une tâche').click();
    const field = page.getByLabel('Nom de la tâche');
    await field.fill('Aller au supermarché');
    await field.press('Enter');
    const done = page.getByRole('checkbox', { name: 'Aller au supermarché' });
    await done.click();
    await expect(page.getByRole('button', { name: 'Terminées aujourd’hui 1' })).toBeVisible();
    await expect(done).toBeChecked();
    await page.reload();
    await expect(done).toBeChecked();
    await done.click();
    await expect(done).not.toBeChecked();
    await button('Aller au supermarché').click();
    await button('Sans date').click();
    await button('Enregistrer').click();
    await expect(done).toHaveCount(0);
    await button('Tout voir, tâches').click();
    await expect(done).toBeVisible();
    await button('Aller au supermarché').click();
    await button('Supprimer la tâche').click();
    const confirmation = page.getByRole('alertdialog', { name: 'Supprimer cette tâche ?' });
    await expect(confirmation.getByRole('button', { name: 'Garder' })).toBeFocused();
    await confirmation.getByRole('button', { name: 'Garder' }).click();
    await expect(field).toHaveValue('Aller au supermarché');
    await field.fill('Modifications non enregistrées');
    await button('Annuler').click();
    const discard = page.getByRole('alertdialog', { name: 'Quitter sans enregistrer ?' });
    await discard.getByRole('button', { name: 'Rester' }).click();
    await expect(field).toHaveValue('Modifications non enregistrées');
    await button('Supprimer la tâche').click();
    await confirmation.getByRole('button', { name: 'Supprimer' }).click();
    await expect(page.getByRole('heading', { name: 'Toutes les tâches' })).toBeVisible();
    await expect(done).toHaveCount(0);
    await page.locator('main').getByRole('button', { name: 'Retour' }).first().click();
    await button('Menu personnel').click();
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Espace privé', exact: true })).toBeVisible();
  });
}
