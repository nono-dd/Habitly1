import { test, expect } from '@playwright/test';
import { ouvrir, allerA } from './app.ts';

/**
 * Invariants de mise en page, mesurés dans un vrai navigateur.
 *
 * Ce qu'on garde ici : uniquement ce qui se voit à la géométrie et que ni les
 * types ni jsdom ne peuvent attraper. Trois règles, valables à toute taille :
 *
 *   1. la vue occupe l'écran — cadre = viewport, aucune bande morte ;
 *   2. la page elle-même ne défile JAMAIS — un seul ascenseur, dans `<main>` ;
 *   3. tout le contenu reste atteignable — la navigation reste dans l'écran et
 *      le bas de la liste se rejoint au défilement.
 *
 * La régression qui a motivé ce fichier : une colonne intermédiaire sans
 * `min-h-0` débordait du cadre, qui la rognait ; sur téléphone, la barre de
 * navigation partait 365 px sous l'écran et `<main>` refusait de défiler. Types
 * et tests unitaires étaient au vert.
 */

const TAILLES = [
  { nom: 'téléphone', width: 375, height: 812 },
  { nom: 'téléphone court', width: 360, height: 560 },
  { nom: 'tablette', width: 768, height: 1024 },
  { nom: 'portable court', width: 1280, height: 720 },
  { nom: 'grand écran', width: 1920, height: 1080 },
] as const;

test.describe('barre de navigation du bas', () => {
  // La taille la plus contrainte : c'est là que les libellés débordent d'abord.
  test.use({ viewport: { width: 320, height: 568 } });

  test('les libellés tiennent dans leur bouton', async ({ page }) => {
    await ouvrir(page);

    const mesures = await page.evaluate(() => {
      const barre = [...document.querySelectorAll('nav')].find(
        (n) => n.getBoundingClientRect().height > 0,
      )!;
      return [...barre.querySelectorAll('button')].map((b) => {
        const libellé = b.querySelector('span:last-child');
        const rb = b.getBoundingClientRect();
        const rl = libellé?.getBoundingClientRect();
        return {
          texte: b.textContent?.trim() || b.getAttribute('aria-label'),
          bouton: Math.round(rb.width),
          hauteur: Math.round(rb.height),
          texteLarge: rl ? Math.round(rl.width) : 0,
        };
      });
    });

    // Un libellé aussi large que son bouton est à l'exacte limite du
    // débordement : c'était le cas d'« Aujourd'hui » à six destinations.
    for (const m of mesures) {
      expect(m.texteLarge, `libellé « ${m.texte} » trop large pour son bouton`).toBeLessThan(
        m.bouton - 4,
      );
    }

    // Le bouton de création doit rester confortable (Apple HIG : 44 px).
    const création = mesures.find((m) => m.texte?.startsWith('Créer'))!;
    expect(création.hauteur).toBeGreaterThanOrEqual(44);
  });

  test('« Activité » reste atteignable malgré son retrait de la barre', async ({ page }) => {
    await ouvrir(page);
    await expect(
      page.getByRole('navigation').getByRole('button', { name: 'Activité', exact: true }),
    ).toHaveCount(0);

    await allerA(page, 'Activité');
    await expect(page.getByRole('heading', { name: 'Activité' })).toBeVisible();
  });
});

for (const taille of TAILLES) {
  test(`${taille.nom} (${taille.width}×${taille.height}) : plein écran, un seul défilement`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: taille.width, height: taille.height });
    await ouvrir(page);

    const mesures = await page.evaluate(() => {
      const defilante = document.scrollingElement!;
      const cadre = document.getElementById('root')!.firstElementChild!.firstElementChild!;
      const principal = document.querySelector('main')!;
      const r = cadre.getBoundingClientRect();
      return {
        viewport: { w: innerWidth, h: innerHeight },
        cadre: { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top) },
        debordementPageY: defilante.scrollHeight - defilante.clientHeight,
        debordementPageX: defilante.scrollWidth - defilante.clientWidth,
        mainVisible: Math.round(principal.getBoundingClientRect().height),
        mainContenu: principal.scrollHeight,
      };
    });

    // 1. La vue occupe tout l'écran, à ras des bords.
    expect(mesures.cadre).toEqual({
      w: mesures.viewport.w,
      h: mesures.viewport.h,
      x: 0,
      y: 0,
    });

    // 2. La page ne défile pas — ni verticalement (double ascenseur) ni
    //    horizontalement (contenu plus large que l'écran).
    expect(mesures.debordementPageY).toBe(0);
    expect(mesures.debordementPageX).toBe(0);

    // Garde-fou du garde-fou : si le contenu tenait dans l'écran, les
    // assertions de défilement ci-dessous ne prouveraient plus rien.
    expect(mesures.mainContenu).toBeGreaterThan(mesures.mainVisible);
  });

  test(`${taille.nom} : la navigation reste à l'écran et le bas du contenu est atteignable`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: taille.width, height: taille.height });
    await ouvrir(page);

    const nav = page.getByRole('navigation');
    await expect(nav).toBeVisible();

    const apres = await page.evaluate(() => {
      const principal = document.querySelector('main')!;
      principal.scrollTop = principal.scrollHeight;
      const barre = [...document.querySelectorAll('nav')]
        .map((n) => n.getBoundingClientRect())
        .find((r) => r.height > 0)!;
      return {
        navBas: Math.round(barre.bottom),
        navHaut: Math.round(barre.top),
        hauteurEcran: innerHeight,
        // `<main>` a-t-il réellement défilé jusqu'en bas ?
        resteADefiler: principal.scrollHeight - principal.scrollTop - principal.clientHeight,
      };
    });

    // La barre (du bas ou latérale) reste entièrement dans l'écran, même une
    // fois le contenu défilé — c'est précisément ce qui avait cassé.
    expect(apres.navHaut).toBeGreaterThanOrEqual(0);
    expect(apres.navBas).toBeLessThanOrEqual(apres.hauteurEcran);
    expect(apres.resteADefiler).toBeLessThanOrEqual(1);

    // Et ce qui ferme l'accueil est bien lisible en fin de course.
    await expect(page.getByRole('button', { name: 'Créer un objectif' })).toBeInViewport();
  });
}
