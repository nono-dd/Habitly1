import { test, expect } from '@playwright/test';
import { ouvrir, allerA } from './app.ts';

/**
 * « Tout reste sur cet appareil » — c'est la promesse affichée à l'écran de
 * bienvenue et l'un des partis pris du projet (pas de backend, cf. CLAUDE.md).
 *
 * Elle était pourtant fausse : chaque chargement appelait `fonts.googleapis.com`
 * puis `fonts.gstatic.com`, qui voient l'adresse IP de l'utilisateur et l'heure
 * de ses visites. Les polices sont désormais servies par l'app (cf.
 * src/fonts.css) — ce test empêche qu'une dépendance externe se réintroduise
 * sans qu'on le remarque.
 */
test('aucune requête ne sort vers un tiers', async ({ page, baseURL }) => {
  const externes: string[] = [];
  page.on('request', (requête) => {
    const url = requête.url();
    if (!url.startsWith(baseURL!) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externes.push(`${requête.method()} ${url}`);
    }
  });

  await ouvrir(page);
  for (const onglet of ['Stats', 'Objectifs', 'Réussites', 'Activité']) {
    await allerA(page, onglet);
  }

  expect(externes, 'requêtes sortantes vers un domaine tiers').toEqual([]);
});

test('la typographie tient sans réseau', async ({ page, context }) => {
  await ouvrir(page);

  // Coupe tout ce qui n'est pas déjà chargé, puis recharge : une police restée
  // sur un CDN se verrait immédiatement (repli système).
  await context.route('**', (route) =>
    route.request().url().startsWith('http://localhost') ? route.continue() : route.abort(),
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: /Bonjour|Bonsoir/ })).toBeVisible();

  const policesChargées = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
  });

  expect(new Set(policesChargées)).toContain('DM Sans');
  expect(new Set(policesChargées)).toContain('Space Grotesk');
});
