import { test, expect, type Page } from '@playwright/test';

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

/** Assez d'habitudes pour dépasser la hauteur de n'importe quel écran testé. */
const HABITUDES = Array.from({ length: 12 }, (_, i) => ({
  id: `h${i}`,
  name: `Habitude ${i + 1}`,
  icon: 'sun',
  color: '#7C8BFF',
  frequency: { type: 'DAILY' },
  tracking: { type: 'BOOLEAN' },
  createdAt: '2026-01-01T00:00:00.000Z',
  archived: false,
  order: i,
  activeTimerStartedAt: null,
}));

/**
 * Ouvre l'app avec un profil et des habitudes.
 *
 * Le profil passe par `localStorage` (c'est là qu'il vit) pour sauter l'écran de
 * bienvenue. Les habitudes sont écrites dans IndexedDB APRÈS un premier
 * chargement : c'est Dexie qui crée la base et ses index au démarrage, les
 * recréer à la main ici reviendrait à dupliquer le schéma et à le laisser
 * dériver.
 */
async function ouvrir(page: Page) {
  /* Horloge figée, comme dans `app.ts`. Sans elle, la salutation suit l'heure
     réelle (`greeting` : « Bonne nuit » avant 6 h, « Bonjour » avant 18 h,
     « Bonsoir » ensuite) : ces tests passaient donc la journée et échouaient
     tous à partir de 18 h, sur une attente qui n'acceptait que « Bonjour ». */
  await page.clock.setFixedTime(new Date('2026-08-12T10:30:00'));

  await page.addInitScript(() => {
    localStorage.setItem(
      'habit-tracker:profile',
      JSON.stringify({ firstName: 'Test', lastName: 'Local' }),
    );
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Bonjour/ })).toBeVisible();

  await page.evaluate(async (habitudes) => {
    const base = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open('habit-tracker');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = base.transaction('habits', 'readwrite');
    for (const h of habitudes) tx.objectStore('habits').put(h);
    await new Promise((res, rej) => {
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
    base.close();
  }, HABITUDES);

  await page.reload();
  await expect(page.getByText('Habitude 12')).toBeVisible();
}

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

    // Et la dernière habitude de la liste est bien lisible en fin de course.
    await expect(page.getByText('Habitude 12')).toBeInViewport();
  });
}
