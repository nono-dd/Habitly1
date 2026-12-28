import { expect, test, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { ouvrir, HABITUDES } from './app.ts';

async function serviceWorkerPret(page: Page) {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 20_000 });
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
}

test('PWA : hors ligne, modification durable, écrans différés et réouverture', async ({ context, page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ouvrir(page);
  await serviceWorkerPret(page);
  const precache = await page.evaluate(async () => {
    const keys = await caches.keys();
    const urls = (await Promise.all(keys.map(async key => (await (await caches.open(key)).keys()).map(r => r.url)))).flat();
    return { index: urls.some(url => url.includes('/index.html')), font: urls.some(url => url.includes('DMSans-latin.woff2')), stats: urls.some(url => url.includes('StatsScreen-')) };
  });
  expect(precache).toEqual({ index: true, font: true, stats: true });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Habitude 24')).toBeVisible();
  await page.getByRole('button', { name: /^Cocher.*Habitude 3$/ }).click();
  await expect(page.getByRole('button', { name: /^Décocher.*Habitude 3$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter une tâche', exact: true }).click();
  await page.getByLabel('Nom de la tâche').fill('Écrire hors ligne');
  expect(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', {cancelable:true})))).toBe(false);
  await page.getByLabel('Nom de la tâche').press('Enter');
  await page.getByRole('checkbox', { name: 'Écrire hors ligne' }).click();
  await expect(page.getByRole('checkbox', { name: 'Écrire hors ligne' })).toBeChecked();
  const nav = page.getByRole('navigation');
  await nav.getByRole('button', { name: 'Progression', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Statistiques' })).toBeVisible();
  await expect(page.getByText(/Fait .* fois sur .* prévues/)).toBeVisible();
  await nav.getByRole('button', { name: 'Objectifs', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Objectifs', exact: true })).toBeVisible();
  const origin = new URL(page.url()).origin;
  await page.close();
  // Nouvelle page dans le même profil, pas un nouvel onglet conservé par React.
  const reopened = await context.newPage();
  await reopened.clock.setFixedTime(new Date('2026-08-12T10:30:00'));
  await reopened.goto(origin);
  await expect(reopened.getByRole('checkbox', { name: 'Écrire hors ligne' })).toBeChecked();
  await expect(reopened.getByRole('button', { name: /^Décocher.*Habitude 3$/ })).toBeVisible();
  await context.setOffline(false);
});

test('PWA : un chronomètre hors ligne survit au rechargement sans doubler sa durée', async ({context,page}) => {
  await ouvrir(page);
  const timer = { ...HABITUDES[0], id:'timer-pwa', name:'Session de test', tracking:{type:'QUANTITY', unit:'min', target:30, inputMode:'timer'} };
  await page.evaluate(async value => {
    const base = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('habit-tracker'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const tx = base.transaction('habits','readwrite');
    tx.objectStore('habits').put(value);
    await new Promise<void>((res,rej)=>{tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);});
    base.close();
  },timer);
  await serviceWorkerPret(page);
  await context.setOffline(true);
  await page.reload();
  const open = page.getByRole('button',{name:/^Saisir.*Session de test$/});
  await open.click();
  await page.getByRole('button',{name:'Démarrer',exact:true}).click();
  await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-08-12T10:35:00'));
  await page.reload();
  await expect(page.getByText('Session en cours',{exact:true})).toBeVisible();
  await open.click();
  await page.getByRole('button',{name:'Arrêter',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Session en cours',{exact:true})).toHaveCount(0);
  const values = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open('habit-tracker');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    const tx=db.transaction('habitLogs');
    const rows=await new Promise<{value?:number}[]>((res,rej)=>{const req=tx.objectStore('habitLogs').index('habitId').getAll('timer-pwa');req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error);});db.close();
    return rows.map(row=>row.value);
  });
  expect(values).toEqual([5]);
  await context.setOffline(false);
});

test('PWA : une mise à jour attend les fenêtres ouvertes et conserve une saisie', async ({ context, page }) => {
  // Serveur isolé de test : le même build, un index révisé et un SW révisé.
  // Ce test ne modifie ni dist, ni une origine utilisateur, ni un déploiement.
  const dist = resolve('dist');
  const originalSW = await readFile(resolve(dist, 'sw.js'), 'utf8');
  const originalIndex = await readFile(resolve(dist, 'index.html'), 'utf8');
  const revisedSW = originalSW.replace(/url:"index\.html",revision:"[a-f0-9]+"/, 'url:"index.html",revision:"pwa-recette-version-2"');
  expect(revisedSW).not.toBe(originalSW);
  let v2 = false;
  const mime: Record<string, string> = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
  const server = createServer(async (req, res) => {
    const file = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/^\//, '') || 'index.html';
    try {
      const path = resolve(dist, file);
      if (!path.startsWith(dist + '\\') && !path.startsWith(dist + '/')) { res.writeHead(403).end(); return; }
      const content = file === 'sw.js' ? (v2 ? revisedSW : originalSW) : file === 'index.html' ? (v2 ? originalIndex.replace('<title>Hability</title>', '<title>Hability V2 test</title>') : originalIndex) : await readFile(path);
      res.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(content);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Adresse de test indisponible');
  const origin = `http://127.0.0.1:${address.port}`;
  try {
    await page.addInitScript(() => localStorage.setItem('habit-tracker:profile', JSON.stringify({ firstName: 'Test', lastName: 'PWA' })));
    await page.goto(origin);
    await serviceWorkerPret(page);
    await page.getByRole('button', { name: 'Ajouter une tâche', exact: true }).click();
    await page.getByLabel('Nom de la tâche').fill('Saisie à protéger');
    const second = await context.newPage();
    await second.goto(origin);
    await serviceWorkerPret(second);
    v2 = true;
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update().then(() => true));
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting);
    await expect(page.getByLabel('Nom de la tâche')).toHaveValue('Saisie à protéger');
    await expect(second).toHaveTitle('Hability');
    // Une fermeture ne suffit pas tant qu'un autre client contrôle V1.
    await second.close();
    expect(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(true);
    await page.getByLabel('Nom de la tâche').press('Enter');
    await expect(page.getByRole('checkbox', { name: 'Saisie à protéger' })).toBeVisible();
    await page.close();
    const updated = await context.newPage();
    await updated.goto(origin);
    await expect(updated).toHaveTitle('Hability V2 test', { timeout: 15_000 });
    await expect(updated.getByRole('checkbox', { name: 'Saisie à protéger' })).toBeVisible();
    await serviceWorkerPret(updated);
    await context.setOffline(true);
    await updated.reload();
    await expect(updated).toHaveTitle('Hability V2 test');
    await expect(updated.getByRole('checkbox', { name: 'Saisie à protéger' })).toBeVisible();
    await context.setOffline(false);
    await updated.close();
  } finally {
    await new Promise<void>(done => { server.close(() => done()); server.closeAllConnections(); });
  }
});

test('PWA : 5 années de réalisations, progression et saisie restent disponibles', async ({ page }, info) => {
  await ouvrir(page);
  const count = await page.evaluate(async (habits) => {
    const base = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('habit-tracker'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const tx = base.transaction(['habits', 'habitLogs'], 'readwrite');
    const logs = tx.objectStore('habitLogs');
    const ref = new Date('2026-08-12T12:00:00Z');
    let count = 0;
    for (const [i, h] of habits.entries()) {
      tx.objectStore('habits').put({ ...h, createdAt: '2021-07-01T12:00:00Z' });
      for (let d = 1; d <= 1825; d++) {
        if ((i + d) % 3 === 0) continue;
        const date = new Date(ref.getTime() - d * 86400000).toISOString().slice(0, 10);
        logs.put({ id: `${h.id}-${date}`, habitId: h.id, date, createdAt: `${date}T10:00:00Z` });
        count++;
      }
    }
    await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
    base.close();
    return count;
  }, HABITUDES);
  expect(count).toBeGreaterThan(29_000);
  const start = performance.now();
  await page.reload();
  await expect(page.getByText('Habitude 24')).toBeVisible();
  const homeMs = performance.now() - start;
  const statsStart = performance.now();
  await page.getByRole('navigation').getByRole('button', { name: 'Progression' }).click();
  await expect(page.getByText(/Fait .* fois sur .* prévues/)).toBeVisible();
  const statsMs = performance.now() - statsStart;
  await page.getByRole('button', { name: '90 j', exact: true }).click();
  await expect(page.getByText(/Régularité sur les 90 derniers jours/)).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: /^Aujourd.hui$/ }).click();
  await page.getByRole('button', { name: /^Cocher.*Habitude 3$/ }).click();
  await expect(page.getByRole('button', { name: /^Décocher.*Habitude 3$/ })).toBeVisible();
  await info.attach('mesures-fixture', { body: JSON.stringify({ count, homeMs, statsMs }), contentType: 'application/json' });
  console.log('Mesures navigateur (fixture) :', { count, homeMs: Math.round(homeMs), statsMs: Math.round(statsMs) });
});
