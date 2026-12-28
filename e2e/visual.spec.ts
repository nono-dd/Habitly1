import { test, expect } from '@playwright/test';
import { ouvrir, allerA, ouvrirDerniersJours, ouvrirFiche, policesPrêtes, interfaceStabilisée, remonterEnHaut } from './app.ts';

/**
 * Références visuelles — filet du chantier de consolidation du design.
 *
 * Elles ne décrivent AUCUNE règle : elles gèlent l'apparence pour que chaque
 * modification produise un diff à relire. C'est indispensable pour un balayage
 * qui touche 253 valeurs dans 22 fichiers : un écart de 2 px sur un écran qu'on
 * ne regardait pas passerait sinon inaperçu jusqu'à l'usage.
 *
 * Quand un diff est VOULU : `npx playwright test visual --update-snapshots`,
 * après avoir relu les images produites dans `test-results/`.
 *
 * Tout ce qui pourrait bouger sans qu'on y touche est neutralisé en amont
 * (cf. `app.ts`) : horloge figée, données fixes, animations désactivées par
 * Playwright.
 */

const ÉCRANS = [
  { nom: 'accueil', onglet: null },
  { nom: 'stats', onglet: 'Stats' },
  { nom: 'objectifs', onglet: 'Objectifs' },
  { nom: 'reussites', onglet: 'Réussites' },
  { nom: 'activite', onglet: 'Activité' },
] as const;

const TAILLES = [
  { nom: 'mobile', width: 375, height: 812 },
  { nom: 'bureau', width: 1280, height: 720 },
] as const;

for (const taille of TAILLES) {
  test.describe(taille.nom, () => {
    test.use({ viewport: { width: taille.width, height: taille.height } });

    for (const écran of ÉCRANS) {
      test(`${écran.nom}`, async ({ page }) => {
        await ouvrir(page);
        if (écran.onglet) await allerA(page, écran.onglet);
        await policesPrêtes(page);
      await interfaceStabilisée(page);
      await remonterEnHaut(page);
        await interfaceStabilisée(page);
      await remonterEnHaut(page);
        await remonterEnHaut(page);
        await expect(page).toHaveScreenshot(`${écran.nom}-${taille.nom}.png`, {
          // Le rendu du texte varie d'un centième entre machines ; on cherche
          // des déplacements de mise en page, pas de l'anticrénelage.
          maxDiffPixelRatio: 0.01,
        });
      });
    }

    test('derniers jours', async ({ page }) => {
      await ouvrir(page);
      await ouvrirDerniersJours(page);
      await policesPrêtes(page);
      await interfaceStabilisée(page);
      await remonterEnHaut(page);
      await expect(page).toHaveScreenshot(`derniers-jours-${taille.nom}.png`, {
        maxDiffPixelRatio: 0.01,
      });
    });

    test('détail d’une habitude', async ({ page }) => {
      await ouvrir(page);
      await ouvrirFiche(page, 'Habitude 1');
      // Sur ordinateur, le calendrier est déjà à côté.
      if (taille.width < 1280) await page.getByRole('button', { name: 'Voir le calendrier' }).click();
      await expect(page.getByText('Série actuelle')).toBeVisible();
      await policesPrêtes(page);
      await interfaceStabilisée(page);
      await remonterEnHaut(page);
      await expect(page).toHaveScreenshot(`detail-${taille.nom}.png`, {
        maxDiffPixelRatio: 0.01,
      });
    });
  });
}
