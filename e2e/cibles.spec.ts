import { test, expect } from '@playwright/test';
import { ouvrir, allerA } from './app.ts';

/**
 * Taille des cibles tactiles — WCAG 2.2, critère 2.5.8 « Target Size (Minimum) »,
 * niveau AA : 24×24 px CSS au minimum.
 *
 * Le critère prévoit une exception d'ESPACEMENT : une cible plus petite reste
 * conforme si un cercle de 24 px centré sur elle ne recoupe le cercle d'aucune
 * autre cible. C'est pourquoi le test ne mesure pas seulement la taille, mais
 * aussi la distance aux voisines — sinon il condamnerait des boutons pourtant
 * conformes, et on apprendrait à ignorer ses alertes.
 *
 * Le seuil confortable reste 44 px (Apple HIG, et WCAG 2.5.5 niveau AAA) ; il
 * n'est pas imposé ici, mais c'est la cible visée par le design.
 */

const MINIMUM_AA = 24;

const ÉCRANS = ['Aujourd’hui', 'Stats', 'Objectifs', 'Réussites', 'Activité'] as const;

// La tablette est tactile elle aussi, et l'accueil y devient un tableau serré.
const TAILLES = [
  { nom: 'téléphone', width: 375, height: 812 },
  { nom: 'tablette', width: 820, height: 1180 },
] as const;

for (const { nom, width, height } of TAILLES) for (const onglet of ÉCRANS) {
  test(`${nom}, ${onglet} : aucune cible sous ${MINIMUM_AA} px sans l'espacement requis`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await ouvrir(page);
    if (onglet !== 'Aujourd’hui') await allerA(page, onglet);

    const fautives = await page.evaluate((minimum) => {
      const cibles = [...document.querySelectorAll('button, [role="button"], a, input, select')]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0);

      const trop_petites = cibles.filter(
        ({ r }) => r.width < minimum || r.height < minimum,
      );

      return trop_petites
        .filter(({ r }) => {
          // Exception d'espacement : le cercle de 24 px centré sur la cible ne
          // doit recouper aucune autre cible.
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const rayon = minimum / 2;
          return cibles.some(({ r: autre }) => {
            if (autre === r) return false;
            const proche_x = Math.max(autre.left, Math.min(cx, autre.right));
            const proche_y = Math.max(autre.top, Math.min(cy, autre.bottom));
            return Math.hypot(cx - proche_x, cy - proche_y) < rayon;
          });
        })
        .map(({ el, r }) => ({
          libellé: el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30) || el.tagName,
          largeur: Math.round(r.width),
          hauteur: Math.round(r.height),
        }));
    }, MINIMUM_AA);

    expect(fautives, `cibles trop petites et trop proches d'une voisine`).toEqual([]);
  });
}
