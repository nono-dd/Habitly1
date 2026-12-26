import { test, expect, type Page } from '@playwright/test';
import { ouvrir } from './app.ts';

/**
 * Ne rien perdre : le retour du téléphone, les formulaires modifiés et « Annuler »,
 * contre le vrai historique du navigateur et la vraie base.
 */
const TELEPHONE = { width: 375, height: 812 };
const accueil = (page: Page) => page.getByRole('heading', { name: /Bonjour/ });
const cliquer = (page: Page, nom: string | RegExp) =>
  page.getByRole('button', { name: nom }).locator('visible=true').first().click();

test('retour ferme la feuille sans quitter l’accueil, et la note écrite est gardée', async ({ page }) => {
  await page.setViewportSize(TELEPHONE);
  await ouvrir(page);
  const note = page.getByLabel('Note du jour');
  await cliquer(page, /^Ajouter une note : Habitude 1$/);
  await note.fill('Écrite sans enregistrer');
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(accueil(page)).toBeVisible();

  await page.reload();
  await cliquer(page, /^Ajouter une note : Habitude 1$/);
  await expect(note).toHaveValue('Écrite sans enregistrer');
  await page.keyboard.press('Escape');

  // Une feuille ouverte dans une fiche : d'abord la feuille, puis la fiche.
  await page.getByText('Habitude 3', { exact: true }).first().click();
  await cliquer(page, 'Mettre en pause');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Série actuelle')).toBeVisible();
  await page.goBack();
  await expect(accueil(page)).toBeVisible();
});

test('un formulaire modifié demande avant de partir, par le retour comme par le menu', async ({ page }) => {
  await ouvrir(page);
  const champ = page.getByLabel('Que veux-tu faire ?');
  const question = page.getByRole('alertdialog', { name: 'Quitter sans enregistrer ?' });

  await cliquer(page, 'Nouvelle habitude');
  await expect(champ).toBeFocused();
  // L'entrée d'historique suit l'affichage d'un instant ; aucun doigt n'est aussi rapide.
  await page.waitForFunction(() => history.state?.appNav === 1);
  await page.goBack(); // rien d'écrit : aucune question
  await expect(accueil(page)).toBeVisible();

  await cliquer(page, 'Nouvelle habitude');
  await champ.fill('Lire 20 pages');
  // Un robot va plus vite que l'app : sans son entrée d'historique, le retour quitterait la page.
  await page.waitForFunction(() => (history.state as { appNav?: number } | null)?.appNav === 1);
  await page.goBack();
  await expect(question).toBeVisible();
  await page.goBack(); // le retour ferme la question, pas le formulaire
  await expect(question).toHaveCount(0);
  await expect(champ).toHaveValue('Lire 20 pages');

  await cliquer(page, 'Stats');
  await question.getByRole('button', { name: 'Rester' }).click();
  await expect(champ).toHaveValue('Lire 20 pages');
  await cliquer(page, 'Stats');
  await question.getByRole('button', { name: 'Quitter' }).click();
  await expect(page.getByRole('heading', { name: 'Statistiques' })).toBeVisible();

  // Repartir d'un formulaire abandonné donne un formulaire vierge.
  await cliquer(page, 'Nouvelle habitude');
  await champ.fill('Abandonnée');
  await cliquer(page, 'Nouvelle habitude');
  await question.getByRole('button', { name: 'Quitter' }).click();
  await expect(champ).toHaveValue('');
});

test('objectif : relevé corrigé, supprimé, annulé ; terminé puis repris', async ({ page }) => {
  await page.setViewportSize(TELEPHONE);
  await ouvrir(page);
  await cliquer(page, 'Objectifs');
  await cliquer(page, 'Nouvel objectif');
  await page.getByLabel('Que veux-tu atteindre ?').fill('Perdre 5 kg en 6 mois');
  await cliquer(page, /^Mesure/);
  await page.getByLabel('Tu pars de').fill('80');
  await cliquer(page, 'Créer l’objectif');
  await page.getByRole('heading', { name: 'Perdre 5 kg' }).click();

  const valeur = page.getByLabel('Valeur');
  // Le bouton répond toujours : il dit ce qui manque et y mène.
  await cliquer(page, 'Ajouter');
  await expect(page.getByRole('alert')).toHaveText('Écris la valeur relevée.');
  await expect(valeur).toBeFocused();
  await valeur.fill('0');
  await valeur.press('Enter');
  await expect(page.getByText('100 %', { exact: true }).locator('visible=true')).toBeVisible(); // la faute de frappe

  await cliquer(page, 'Corriger : 0 kg, 12 août 2026');
  await page.getByRole('dialog').getByLabel('Valeur').fill('78');
  await page.getByRole('dialog').getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('40 %', { exact: true }).locator('visible=true')).toBeVisible();

  await cliquer(page, 'Supprimer : 78 kg, 12 août 2026');
  await expect(page.getByText('0 %', { exact: true }).locator('visible=true')).toBeVisible();
  await cliquer(page, 'Annuler');
  await expect(page.getByText('40 %', { exact: true }).locator('visible=true')).toBeVisible();

  await cliquer(page, 'Marquer terminé');
  await expect(page.getByText('Jours restants').locator('visible=true')).toHaveCount(0);
  await cliquer(page, 'Annuler');
  await expect(page.getByText('Jours restants').locator('visible=true')).toBeVisible();
  await cliquer(page, 'Abandonner');
  await cliquer(page, 'Masquer le message');
  await cliquer(page, 'Rouvrir l’objectif');
  await expect(page.getByText('Actif', { exact: true })).toBeVisible();
});

test('une sauvegarde importée dit ce qu’elle a restauré', async ({ page }) => {
  await ouvrir(page);
  await cliquer(page, 'Réglages');
  const telechargement = page.waitForEvent('download');
  await cliquer(page, 'Exporter');
  const fichier = await (await telechargement).path();
  await page.locator('input[type=file]').setInputFiles({
    name: 'sauvegarde.json',
    mimeType: 'application/json',
    buffer: await (await import('node:fs/promises')).readFile(fichier),
  });
  await page.getByRole('button', { name: 'Remplacer' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Sauvegarde restaurée : 24 habitudes' })).toBeVisible();
  await expect(accueil(page)).toBeVisible();
});

test('espace privé : le retour quitte le formulaire, pas l’espace', async ({ page }) => {
  await page.setViewportSize(TELEPHONE);
  await ouvrir(page);
  await cliquer(page, 'Réglages');
  await cliquer(page, 'Notes');
  await page.getByLabel(/^Mot de passe/).fill('essai-local');
  await page.getByLabel('Confirmer le mot de passe').fill('essai-local');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  await page.locator('main').getByRole('button', { name: 'Nouvelle habitude' }).click();
  await expect(page.getByLabel('Que veux-tu faire ?')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Verrouiller' })).toBeVisible();

  await cliquer(page, 'Journal');
  await page.getByLabel('Nouvelle note').fill('En cours');
  await cliquer(page, 'Habitudes');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Rester' }).click();
  await expect(page.getByLabel('Nouvelle note')).toHaveValue('En cours');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText('En cours')).toHaveCount(0);
  await cliquer(page, 'Annuler');
  await expect(page.getByText('En cours')).toBeVisible();
});

test('archiver agit aussitôt, et « Annuler » ramène l’habitude', async ({ page }) => {
  await page.setViewportSize(TELEPHONE);
  await ouvrir(page);
  const habitude = page.getByText('Habitude 3', { exact: true }).locator('visible=true');
  await habitude.first().click();
  await cliquer(page, /^Modifier$/);
  await cliquer(page, 'Archiver l’habitude');
  await expect(accueil(page)).toBeVisible();
  await expect(page.getByText('« Habitude 3 » est archivée.')).toBeVisible();
  await expect(habitude).toHaveCount(0);
  await cliquer(page, 'Annuler');
  await expect(habitude.first()).toBeVisible();
});

test('objectif créé : le message permet d’en créer un autre', async ({ page }) => {
  await page.setViewportSize(TELEPHONE);
  await ouvrir(page);
  await cliquer(page, 'Objectifs');
  await cliquer(page, 'Nouvel objectif');
  const champ = page.getByLabel('Que veux-tu atteindre ?');
  await cliquer(page, 'Créer l’objectif');
  await expect(page.getByRole('alert')).toHaveText('Donne un titre à ton objectif.');
  await champ.fill('Refaire mon CV');
  await cliquer(page, 'Créer l’objectif');
  await expect(page.getByText('« Refaire mon CV » est ajouté.')).toBeVisible();
  await cliquer(page, 'En créer un autre');
  await expect(champ).toHaveValue('');
});
