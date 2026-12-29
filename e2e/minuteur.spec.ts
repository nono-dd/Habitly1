import { expect, test, type Page } from '@playwright/test';
import { allerA, HABITUDES, ouvrir, passerOuverture } from './app.ts';

async function ajouter(page: Page, tracking: object, value?: number) {
  await page.evaluate(async ({ habit, value }) => {
    const db = await new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open('habit-tracker'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const tx = db.transaction(['habits', 'habitLogs'], 'readwrite');
    tx.objectStore('habits').put(habit);
    if (value) tx.objectStore('habitLogs').put({ id: 'seance-log', habitId: 'seance', date: '2026-08-12', createdAt: '2026-08-12T07:00:00.000Z', value });
    await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    db.close();
  }, { habit: { ...HABITUDES[0], id: 'seance', name: 'Ma séance', tracking }, value });
  await page.reload();
  await passerOuverture(page);
}
const total = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((res) => { const r = indexedDB.open('habit-tracker'); r.onsuccess = () => res(r.result); });
  const rows = await new Promise<{ value?: number }[]>((res) => { const r = db.transaction('habitLogs').objectStore('habitLogs').index('habitId').getAll('seance'); r.onsuccess = () => res(r.result); });
  db.close();
  return rows.map((l) => l.value);
});

for (const [taille, viewport] of [['mobile', { width: 375, height: 812 }], ['petit', { width: 320, height: 568 }], ['bureau', { width: 1280, height: 800 }]] as const) {
  test(`le minuteur s’ouvre au centre, se réduit, et s’arrête à ce qui manquait (${taille})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await ouvrir(page);
    await ajouter(page, { type: 'QUANTITY', unit: 'min', target: 60, inputMode: 'timer' }, 30);
    await page.getByRole('button', { name: 'Démarrer · Ma séance' }).click();

    const seance = page.getByRole('dialog', { name: 'Ma séance' });
    await expect(seance.getByText('sur 30:00')).toBeVisible();
    await expect(seance.getByText('Déjà 30 min aujourd’hui, sur 60')).toBeVisible();
    const box = (await seance.boundingBox())!;
    expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThan(2);
    // Tout tient sans défiler, arrêt compris.
    expect(await seance.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(viewport.height < 600 ? 60 : 0);

    await seance.getByRole('button', { name: 'Réduire le minuteur' }).click();
    await expect(seance).toHaveCount(0);
    await expect(page.getByRole('main').getByText('Session en cours', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Plein écran' }).click();
    await page.clock.setFixedTime(new Date('2026-08-12T11:01:00'));
    await expect(seance.getByText('Séance terminée')).toBeVisible();
    await seance.getByRole('button', { name: 'Fermer' }).last().click();
    await expect(seance).toHaveCount(0);
    expect(await total(page)).toEqual([60]);
  });
}

test('intervalles : effort, repos, puis seul l’effort est enregistré', async ({ page }) => {
  await ouvrir(page);
  await ajouter(page, { type: 'QUANTITY', unit: 'min', target: 25, inputMode: 'timer', intervals: { work: 300, rest: 60 } });
  await page.getByRole('button', { name: 'Démarrer · Ma séance' }).click();
  const seance = page.getByRole('dialog', { name: 'Ma séance' });
  await expect(seance.getByRole('status')).toHaveText('Effort');
  await page.clock.setFixedTime(new Date('2026-08-12T10:35:20'));
  await expect(seance.getByRole('status')).toHaveText('Repos');
  await expect(seance.getByText('Série 1 sur 5')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-08-12T10:37:00'));
  await expect(seance.getByText('Série 2 sur 5')).toBeVisible();
  await seance.getByRole('button', { name: 'Arrêter' }).click();
  await expect(seance).toHaveCount(0);
  expect(await total(page)).toEqual([6]);
});

test('créer un défi et son habitude sans quitter Objectifs', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await ouvrir(page);
  await allerA(page, 'Objectifs');
  await expect(page.getByRole('button', { name: 'Créer un objectif' })).toBeInViewport();
  await page.getByRole('button', { name: 'Créer un défi' }).click();
  await page.getByRole('button', { name: 'Créer une nouvelle habitude' }).click();
  await page.getByLabel('Nouvelle habitude').fill('Méditer 10 min');
  await page.getByRole('button', { name: 'Lancer le défi' }).click();
  await expect(page.getByRole('heading', { name: 'Objectifs', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '20 jours de Méditer' })).toBeVisible();
});
