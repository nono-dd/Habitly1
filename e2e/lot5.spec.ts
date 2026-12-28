import { test, expect, type Page } from '@playwright/test';
import { ouvrir, allerA } from './app.ts';

/** Nouveaux rythmes, fin, moments, bilan et raccourcis, contre la vraie base. */
const cliquer = (page: Page, nom: string | RegExp) =>
  page.getByRole('button', { name: nom }).locator('visible=true').first().click();

async function creer(page: Page, phrase: string, moment?: 'morning' | 'evening') {
  await page.getByRole('navigation').getByRole('button', { name: 'Créer', exact: true }).click();
  await page.getByRole('button', { name: 'Une habitude', exact: true }).click();
  await page.getByLabel('Que veux-tu faire ?').fill(phrase);
  if (moment) {
    await cliquer(page, /^Moment de la journée/);
    await page.getByRole('combobox', { name: 'Moment de la journée' }).selectOption(moment);
  }
  await cliquer(page, 'Créer l’habitude');
  await expect(page.getByText(/est ajoutée/)).toBeVisible();
}

test('« tous les 3 jours » se crée d’une phrase, se retrouve, et peut finir', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await ouvrir(page);
  await creer(page, 'Arroser tous les 3 jours');
  await page.getByText('Arroser', { exact: true }).locator('visible=true').first().click();
  // À faire aujourd'hui : la prochaine fois ne s'annonce qu'une fois cochée.
  await expect(page.getByText('Tous les 3 jours', { exact: true }).locator('visible=true')).toBeVisible();
  await cliquer(page, /^Aujourd’hui Pas encore fait/);
  await expect(page.getByText(/^Tous les 3 jours, prochaine fois/)).toBeVisible();
  await cliquer(page, /^Aujourd’hui.*Décocher/);
  await cliquer(page, 'Modifier');
  await cliquer(page, /^Rythme/);
  // Demain : plus rien aujourd'hui.
  const demain = await page.evaluate(() => {
    const d = new Date(Date.now() + 864e5);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  });
  await page.getByLabel('Prochaine fois').fill(demain);
  await page.getByLabel(/^Dernier jour/).fill(demain);
  await cliquer(page, 'Enregistrer');
  await cliquer(page, 'Retour');
  await expect(page.getByRole('button', { name: 'Valider : Arroser', exact: true })).toHaveCount(0);
  await cliquer(page, /^Pas prévues aujourd’hui/);
  await cliquer(page, /^Arroser Prochaine fois/);
  await expect(page.getByText(/jusqu’au/).locator('visible=true')).toBeVisible();
});

test('la liste se range par moment choisi, distinct du rappel', async ({ page }) => {
  await ouvrir(page);
  await creer(page, 'Tisane à 7h', 'evening');
  await creer(page, 'Étirements à 21h', 'morning');
  await cliquer(page, 'Réglages');
  await cliquer(page, 'Par moment');
  await allerA(page, 'Aujourd’hui');
  await expect(page.getByRole('heading', { level: 3, name: /^(Matin|Soir|Sans moment)$/ })).toHaveText(['Matin', 'Soir', 'Sans moment']);
  await expect(page.getByRole('group', { name: 'Matin' }).getByText('Étirements', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('group', { name: 'Soir' }).getByText('Tisane', { exact: true })).toBeVisible();
});

test('le bilan de l’année s’ouvre depuis les stats, et le retour y ramène', async ({ page }) => {
  await ouvrir(page);
  await allerA(page, 'Stats');
  await cliquer(page, /^Voir ton année/);
  await expect(page.getByText(/habitudes cochées/)).toBeVisible();
  await expect(page.getByText('Ce que tu as fait le plus')).toBeVisible();
  await page.waitForFunction(() => history.state?.appNav === 2);
  await page.goBack();
  await expect(page.getByText('Par habitude', { exact: true })).toBeVisible();
});

test('au clavier : cocher se défait avec Ctrl+Z, N crée, et tout se coupe', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await ouvrir(page);
  const case3 = page.getByRole('button', { name: /^(Valider|Annuler) : Habitude 3$|^Valider : Habitude 3$/ }).first();
  const avant = await case3.getAttribute('aria-pressed');
  await case3.click();
  await expect(case3).not.toHaveAttribute('aria-pressed', avant!);
  await page.keyboard.press('Control+z');
  await expect(case3).toHaveAttribute('aria-pressed', avant!);
  await expect(page.getByText('« Habitude 3 » : c’est annulé.')).toBeVisible();

  await page.keyboard.press('Digit2');
  await expect(page.getByText('Par habitude', { exact: true })).toBeVisible();
  await page.keyboard.press('n');
  await expect(page.getByLabel('Que veux-tu faire ?')).toHaveValue('');
  await cliquer(page, 'Retour');

  await cliquer(page, 'Réglages');
  await cliquer(page, 'Coupés');
  await allerA(page, 'Aujourd’hui');
  await page.keyboard.press('n');
  await expect(page.getByLabel('Que veux-tu faire ?')).toHaveCount(0);
});
