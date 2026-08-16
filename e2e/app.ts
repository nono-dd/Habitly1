import { expect, type Page } from '@playwright/test';

/**
 * Amorçage commun aux tests en vrai navigateur : un profil, des habitudes et des
 * check-ins, dans un état FIGÉ et reproductible.
 *
 * Rien n'est aléatoire ni relatif à l'horloge : les comparaisons visuelles ne
 * toléreraient pas qu'une série passe de 12 à 13 jours du jour au lendemain.
 */

/** Jour de référence des tests. Toutes les dates générées en découlent. */
export const AUJOURD_HUI = '2026-08-12';

/** Assez d'habitudes pour dépasser la hauteur de n'importe quel écran testé. */
export const HABITUDES = Array.from({ length: 12 }, (_, i) => ({
  id: `h${i}`,
  name: `Habitude ${i + 1}`,
  icon: ['sun', 'book', 'droplet', 'flame'][i % 4],
  color: ['#7C8BFF', '#5FD3A6', '#E0709A', '#E8B75D'][i % 4],
  frequency: { type: 'DAILY' },
  tracking: { type: 'BOOLEAN' },
  createdAt: '2025-01-01T00:00:00.000Z',
  archived: false,
  order: i,
  activeTimerStartedAt: null,
}));

/**
 * Historique déterministe : chaque habitude a une série de longueur connue.
 *
 * Les deux premières sont VALIDÉES AUJOURD'HUI, à dessein. Plusieurs commandes
 * ne existent que dans cet état — le bouton « Ajouter une note » n'apparaît que
 * sur une habitude déjà cochée. Sans ça, les tests de cibles tactiles passaient
 * à vide sur le bouton le plus petit de l'app.
 */
export const LOGS = HABITUDES.flatMap((h, index) => {
  const validéeAujourdHui = index < 2;
  const jours = 5 + index * 3; // 5, 8, 11… jours consécutifs
  return Array.from({ length: jours }, (_, j) => {
    const d = new Date(`${AUJOURD_HUI}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (validéeAujourdHui ? j : j + 1));
    const date = d.toISOString().slice(0, 10);
    return { id: `${h.id}-${date}`, habitId: h.id, date, createdAt: `${date}T08:00:00.000Z` };
  });
});

/** Un défi en cours : l'écran Objectifs a sinon sa carte de suppression absente. */
export const DÉFIS = [
  {
    id: 'defi-1',
    habitId: HABITUDES[0]!.id,
    month: AUJOURD_HUI.slice(0, 7),
    targetDays: 20,
    createdAt: `${AUJOURD_HUI}T08:00:00.000Z`,
  },
];

/**
 * Ouvre l'app prête à l'emploi.
 *
 * Le profil passe par `localStorage` (c'est là qu'il vit) pour sauter l'écran de
 * bienvenue. Les données passent par IndexedDB APRÈS un premier chargement :
 * c'est Dexie qui crée la base et ses index au démarrage, les recréer à la main
 * ici reviendrait à dupliquer le schéma et à le laisser dériver.
 */
export async function ouvrir(page: Page) {
  /* Horloge figée au jour de référence. Sans cela, l'en-tête afficherait la date
     du jour et les séries se casseraient dès le lendemain : les références
     visuelles seraient périmées toutes les 24 h.
     `setFixedTime` et non `install` : on fige ce que l'app LIT de l'horloge, sans
     remplacer les minuteurs — l'app en pose plusieurs (passage de minuit, arrêt
     automatique des chronos) et les neutraliser changerait son comportement. */
  await page.clock.setFixedTime(new Date(`${AUJOURD_HUI}T10:30:00`));

  await page.addInitScript(() => {
    localStorage.setItem(
      'habit-tracker:profile',
      JSON.stringify({ firstName: 'Test', lastName: 'Local' }),
    );
    // Coupe le rappel de sauvegarde : il apparaît au bout de quelques jours et
    // ferait bouger la mise en page selon la date d'exécution.
    localStorage.setItem('habit-tracker:lastBackupAt', new Date().toISOString());
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Bonjour|Bonsoir/ })).toBeVisible();

  await page.evaluate(
    async ({ habitudes, logs, défis }) => {
      const base = await new Promise<IDBDatabase>((res, rej) => {
        const r = indexedDB.open('habit-tracker');
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const tx = base.transaction(['habits', 'habitLogs', 'challenges'], 'readwrite');
      for (const h of habitudes) tx.objectStore('habits').put(h);
      for (const l of logs) tx.objectStore('habitLogs').put(l);
      for (const d of défis) tx.objectStore('challenges').put(d);
      await new Promise((res, rej) => {
        tx.oncomplete = res;
        tx.onerror = () => rej(tx.error);
      });
      base.close();
    },
    { habitudes: HABITUDES, logs: LOGS, défis: DÉFIS },
  );

  await page.reload();
  await expect(page.getByText('Habitude 12')).toBeVisible();

  /* Le récap hebdomadaire dépend d'une requête distincte de celle de la liste :
     il peut donc se monter après elle. On attend qu'il soit là avant de mesurer
     ou de photographier, sinon un test sur deux saisit l'état intermédiaire.

     Repéré par son bouton de fermeture plutôt que par son texte : le libellé du
     bandeau a déjà changé une fois (« Ta semaine dernière » → « Semaine
     dernière — N % »), ce qui a fait échouer d'un coup les 31 tests de ce
     dossier. L'intitulé accessible, lui, décrit ce que fait le bouton et ne
     bouge pas avec la rédaction. */
  await expect(page.getByRole('button', { name: 'Masquer le récap de la semaine' })).toBeVisible();
}

/**
 * Attend que les trois familles soient réellement posées.
 *
 * Indispensable avant toute comparaison visuelle : les polices viennent d'un CDN
 * tiers (cf. index.html), leur instant d'arrivée varie donc d'une exécution à
 * l'autre. Avec la police de repli, un texte gagne quelques pixels de large et
 * peut passer à la ligne — décalant tout ce qui suit. Constaté : 20 px d'écart
 * sur l'accueil selon que le récap tenait sur une ligne ou deux.
 *
 * `.then(() => undefined)` : `document.fonts.ready` rend un FontFaceSet, qui
 * n'est pas sérialisable — sans ça la promesse n'est pas réellement attendue.
 */
export async function policesPrêtes(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/**
 * Attend que l'interface ait fini de bouger.
 *
 * L'app monte son contenu par vagues : chaque `useLiveQuery` répond quand il
 * veut, et plusieurs blocs (récap de la semaine, bannière de sauvegarde) ne
 * s'insèrent qu'une fois leurs données arrivées — en poussant tout ce qui suit
 * d'une centaine de pixels. Attendre un élément précis ne règle que le cas
 * qu'on avait prévu ; observer les mutations les couvre tous.
 *
 * Volontairement générique : c'est une barrière de test, pas une description du
 * comportement de l'app.
 */
/**
 * Ramène la zone défilante en haut avant de photographier.
 *
 * Playwright fait défiler un élément jusqu'à lui avant de cliquer dessus. Selon
 * l'instant où les données arrivent, la mise en page diffère au moment du clic
 * et le conteneur peut se retrouver décalé d'une centaine de pixels — la
 * capture montrait alors l'écran défilé sous le récap de la semaine. Seul le
 * test qui clique était touché, les captures sans interaction n'ont jamais
 * bougé : c'est bien le clic qui déplace, pas l'app.
 */
export async function remonterEnHaut(page: Page) {
  await page.evaluate(() => {
    const principal = document.querySelector('main');
    if (principal) principal.scrollTop = 0;
  });
}

export async function interfaceStabilisée(page: Page, calmeMs = 250, plafondMs = 5000) {
  await page.evaluate(
    ({ calmeMs, plafondMs }) =>
      new Promise<void>((résoudre) => {
        let minuteur = 0;
        const observateur = new MutationObserver(() => {
          clearTimeout(minuteur);
          minuteur = window.setTimeout(fini, calmeMs);
        });
        const fini = () => {
          observateur.disconnect();
          clearTimeout(secours);
          résoudre();
        };
        const secours = window.setTimeout(fini, plafondMs);
        minuteur = window.setTimeout(fini, calmeMs);
        observateur.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
      }),
    { calmeMs, plafondMs },
  );
}

/** Titre affiché par chaque destination — sert d'ancre d'attente. */
const TITRES: Record<string, string> = {
  'Aujourd’hui': 'Bonjour',
  Stats: 'Statistiques',
  Objectifs: 'Objectifs',
  Réussites: 'Réussites',
  Activité: 'Activité',
};

/**
 * Va sur une destination et attend que son contenu soit monté (écrans différés).
 *
 * Toutes ne sont pas dans la barre du bas : « Activité » n'y figure plus sur
 * petit écran et s'atteint depuis l'écran Stats (cf. layout/tabs.ts). Le test
 * emprunte donc le même chemin que l'utilisateur, au lieu de supposer un bouton
 * qui n'existe pas à cette taille.
 */
export async function allerA(page: Page, onglet: string) {
  const dansLaBarre = page.getByRole('navigation').getByRole('button', { name: onglet, exact: true });

  if (await dansLaBarre.count()) {
    await dansLaBarre.first().click();
  } else if (onglet === 'Activité') {
    await allerA(page, 'Stats');
    await page.getByRole('button', { name: /fil d’activité/ }).click();
  } else {
    throw new Error(`Destination « ${onglet} » introuvable dans la navigation`);
  }

  await expect(page.getByRole('heading', { name: TITRES[onglet]!, exact: false })).toBeVisible();
}
