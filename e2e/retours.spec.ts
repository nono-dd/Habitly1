import { test, expect, type Page } from '@playwright/test';
import { creerEspacePrive, ouvrir, ouvrirCreation, ouvrirFiche, ouvrirReglages } from './app.ts';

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
  const note = page.getByLabel(/^Note du jour/);
  await cliquer(page, /^Habitude 1$/);
  await note.fill('Écrite sans enregistrer');
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(accueil(page)).toBeVisible();

  await page.reload();
  await cliquer(page, /^Habitude 1$/);
  await expect(note).toHaveValue('Écrite sans enregistrer');
  await page.keyboard.press('Escape');

  // Une feuille ouverte dans une fiche : d'abord la feuille, puis la fiche.
  await ouvrirFiche(page, 'Habitude 3');
  await cliquer(page, 'Options de l’habitude');
  await cliquer(page, 'Mettre en pause');
  await expect(page.getByRole('dialog', { name: /en pause/ })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Voir le calendrier' })).toBeVisible();
  await page.goBack();
  await expect(accueil(page)).toBeVisible();
});

test('un formulaire modifié demande avant de partir, par le retour comme par le menu', async ({ page }) => {
  await ouvrir(page);
  const champ = page.getByLabel('Décris ton habitude');
  const question = page.getByRole('alertdialog', { name: 'Quitter sans enregistrer ?' });

  await ouvrirCreation(page, 'Une habitude');
  await expect(champ).toBeFocused();
  // L'entrée d'historique suit l'affichage d'un instant ; aucun doigt n'est aussi rapide.
  await page.waitForFunction(() => history.state?.appNav === 1);
  await page.goBack(); // rien d'écrit : aucune question
  await expect(accueil(page)).toBeVisible();

  await ouvrirCreation(page, 'Une habitude');
  await champ.fill('Lire 20 pages');
  // Un robot va plus vite que l'app : sans son entrée d'historique, le retour quitterait la page.
  await page.waitForFunction(() => (history.state as { appNav?: number } | null)?.appNav === 1);
  await page.goBack();
  await expect(question).toBeVisible();
  await page.goBack(); // le retour ferme la question, pas le formulaire
  await expect(question).toHaveCount(0);
  await expect(champ).toHaveValue('Lire 20 pages');

  await cliquer(page, 'Progression');
  await question.getByRole('button', { name: 'Rester' }).click();
  await expect(champ).toHaveValue('Lire 20 pages');
  await cliquer(page, 'Progression');
  await question.getByRole('button', { name: 'Quitter' }).click();
  await expect(page.getByRole('heading', { name: 'Progression' })).toBeVisible();

  // Repartir d'un formulaire abandonné donne un formulaire vierge.
  await ouvrirCreation(page, 'Une habitude');
  await champ.fill('Abandonnée');
  await cliquer(page, 'Fermer');
  await question.getByRole('button', { name: 'Quitter' }).click();
  await ouvrirCreation(page, 'Une habitude');
  await expect(champ).toHaveValue('');
});

test('objectif : relevé corrigé, supprimé, annulé ; terminé puis repris', async ({ page }) => {
  await page.setViewportSize(TELEPHONE);
  await ouvrir(page);
  await cliquer(page, 'Objectifs');
  // L'accueil a un bouton du même nom : attendre que l'écran ait changé.
  await expect(page.getByRole('heading', { name: 'Objectifs', level: 1 })).toBeVisible();
  await cliquer(page, 'Créer un objectif');
  await page.getByLabel('Nom de l’objectif').fill('Perdre 5 kg en 6 mois');
  await cliquer(page, 'Continuer');
  await page.getByLabel('Valeur de départ').fill('80');
  await cliquer(page, 'Enregistrer');
  await cliquer(page, /^Perdre 5 kg/);

  const feuille = page.getByRole('dialog');
  await cliquer(page, 'Noter une valeur');
  // Le bouton répond toujours : il dit ce qui manque et y mène.
  const valeur = page.getByRole('textbox', { name: 'Valeur' });
  await cliquer(page, 'Enregistrer');
  await expect(page.getByRole('alert')).toHaveText('Écris la valeur relevée.');
  await expect(valeur).toBeFocused();
  await valeur.fill('0');
  await valeur.press('Enter');
  // La faute de frappe n'est pas prise pour une réussite ; confirmée, elle reste corrigeable.
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('0 kg, c’est bien ça ?');
  await expect(page.getByText('Cible atteinte', { exact: true })).toHaveCount(0);
  await question.getByRole('button', { name: 'Garder 0 kg' }).click();
  await expect(page.getByText('Cible atteinte', { exact: true }).first()).toBeVisible();

  await cliquer(page, 'Corriger : 0 kg, 12 août 2026');
  await feuille.getByLabel('Valeur', { exact: true }).fill('78');
  await feuille.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Encore 3 kg', { exact: true }).first()).toBeVisible();

  await cliquer(page, 'Corriger : 78 kg, 12 août 2026');
  await feuille.getByRole('button', { name: /^Supprimer/ }).click();
  await expect(page.getByText('Aucune valeur pour l’instant.')).toBeVisible();
  await cliquer(page, 'Annuler');
  await expect(page.getByText('Encore 3 kg', { exact: true }).first()).toBeVisible();

  const clore = async (choix: string) => {
    await cliquer(page, 'Options de l’objectif');
    await cliquer(page, 'Clôturer');
    await cliquer(page, choix);
  };
  const rouvrir = page.getByRole('button', { name: 'Rouvrir l’objectif' });
  await clore('Marquer terminé');
  await expect(rouvrir).toBeVisible();
  await cliquer(page, 'Annuler');
  await expect(rouvrir).toHaveCount(0);
  await clore('Arrêter l’objectif');
  await cliquer(page, 'Masquer le message');
  await rouvrir.click();
  await expect(rouvrir).toHaveCount(0);
});

test('une sauvegarde importée dit ce qu’elle a restauré', async ({ page }) => {
  await ouvrir(page);
  await ouvrirReglages(page);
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
  await creerEspacePrive(page);
  await cliquer(page, 'Créer une habitude privée');
  await expect(page.getByLabel('Décris ton habitude')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Verrouiller et quitter' })).toBeVisible();

  await cliquer(page, 'Journal');
  await page.getByLabel('Nouvelle note').fill('En cours');
  await cliquer(page, 'Retour');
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
  const habitude = page.getByRole('button', { name: /^Habitude 3 À faire/ });
  await ouvrirFiche(page, 'Habitude 3');
  await cliquer(page, 'Options de l’habitude');
  await cliquer(page, 'Archiver');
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
  // L'accueil a un bouton du même nom : attendre que l'écran ait changé.
  await expect(page.getByRole('heading', { name: 'Objectifs', level: 1 })).toBeVisible();
  await cliquer(page, 'Créer un objectif');
  const champ = page.getByLabel('Nom de l’objectif');
  await cliquer(page, 'Continuer');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(champ).toBeFocused();
  await champ.fill('Refaire mon CV');
  await cliquer(page, 'Continuer');
  await page.getByRole('textbox', { name: 'Étape 1' }).fill('Relire l’ancien');
  await cliquer(page, 'Enregistrer');
  await expect(page.getByText('« Refaire mon CV » est ajouté.')).toBeVisible();
  await cliquer(page, 'En créer un autre');
  await expect(champ).toHaveValue('');
});
