import { expect, test } from '@playwright/test';
import { ouvrir } from './app.ts';

test('Au clavier : lien de saut, retour de focus et confirmation superposée', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ouvrir(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Aller au contenu principal' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();

  const add = page.getByRole('button', { name: 'Ajouter une tâche' });
  await add.click();
  await expect(page.getByLabel('Nom de la tâche')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();

  const create = page.getByRole('navigation').getByRole('button', { name: 'Créer' });
  await create.click();
  await expect(page.locator('#root')).toHaveAttribute('inert', '');
  // Le moteur des locators Playwright ne modélise pas toujours inert : vérifier
  // le comportement natif du navigateur, pas sa simulation de l'arbre ARIA.
  await create.evaluate((el: HTMLElement) => el.focus());
  await expect(create).not.toBeFocused();
  await page.getByRole('button', { name: 'Une tâche', exact: true }).click();
  const task = page.getByRole('dialog', { name: 'Nouvelle tâche' });
  await expect(task.getByLabel('Nom de la tâche')).toBeFocused();
  await task.getByLabel('Nom de la tâche').fill('Consulter le dossier');
  const cancel = task.getByRole('button', { name: 'Annuler', exact: true });
  await cancel.focus();
  await page.keyboard.press('Enter');
  const question = page.getByRole('alertdialog', { name: 'Quitter sans enregistrer ?' });
  await expect(question.getByRole('button', { name: 'Rester' })).toBeFocused();
  await expect(task.locator('..')).toHaveAttribute('inert', '');
  await cancel.evaluate((el: HTMLElement) => el.focus());
  await expect(question.getByRole('button', { name: 'Rester' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(question.getByRole('button', { name: 'Quitter' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(question.getByRole('button', { name: 'Rester' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(cancel).toBeFocused();
  await expect(task.getByLabel('Nom de la tâche')).toHaveValue('Consulter le dossier');
  await page.keyboard.press('Enter');
  await question.getByRole('button', { name: 'Quitter' }).click();
  await expect(page.locator('#root')).not.toHaveAttribute('inert', '');
  await expect(page.getByRole('navigation')).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  test(`Contrastes des jetons et reflow à 320 px – ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await ouvrir(page);
    // Lit les jetons présents dans le build et choisit leur branche light-dark.
    // Le fond et l'encre calculés par le navigateur sont vérifiés séparément.
    const contrasts = await page.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const scheme = document.documentElement.dataset.theme;
      const dark = scheme === 'dark' || (scheme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
      const luminance = (token: string) => {
        const value = getComputedStyle(probe).getPropertyValue(`--color-${token}`).trim();
        if (!value) throw new Error(`Jeton absent : ${token}`);
        const colors = value.match(/#[\da-f]{3,6}\b/gi);
        const color = colors?.[value.startsWith('light-dark(') && dark ? 1 : 0];
        if (!color) throw new Error(`Jeton non reconnu : ${token} = ${value}`);
        const hex = color.length === 4 ? [...color.slice(1)].map(c => c + c).join('') : color.slice(1);
        const values = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
        const [r, g, b] = values.map(v => { const x = v / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; });
        return .2126 * r! + .7152 * g! + .0722 * b!;
      };
      const pairs: [string, string, number][] = [
        ['ink', 'frame', 4.5], ['ink', 'surface', 4.5], ['muted', 'frame', 4.5], ['muted', 'surface', 4.5],
        ['action-link', 'frame', 4.5], ['danger', 'frame', 4.5], ['danger', 'surface', 4.5],
        ['on-action-primary', 'action-primary', 4.5], ['on-action-create', 'action-create', 4.5],
        // Seuls les jetons livrés par le build sont mesurés : Tailwind écarte
        // les jetons non utilisés (notamment brand-pink et on-progress).
        ['brand-night', 'progress', 4.5],
        ['control', 'surface', 3], ['control', 'frame', 3], ['focus-ring', 'frame', 3],
        ['focus-ring', 'surface', 3], ['on-nav', 'nav', 4.5], ['nav-create-border', 'nav', 3],
      ];
      const result = pairs.map(([a, b, min]) => {
        const x = luminance(a), y = luminance(b);
        return { a, b, min, ratio: (Math.max(x, y) + .05) / (Math.min(x, y) + .05) };
      });
      probe.remove();
      return result;
    });
    await expect(page.locator('body')).toHaveCSS('background-color', theme === 'light' ? 'rgb(235, 239, 255)' : 'rgb(10, 18, 64)');
    await expect(page.locator('body')).toHaveCSS('color', theme === 'light' ? 'rgb(10, 18, 64)' : 'rgb(255, 255, 255)');
    for (const pair of contrasts) expect(pair.ratio, `${pair.a}/${pair.b}`).toBeGreaterThanOrEqual(pair.min);
    const main = page.locator('main');
    const reflow = async () => expect(await main.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await reflow();
    await page.getByRole('button', { name: 'Gérer', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Gérer mes habitudes' })).toBeVisible();
    await reflow();
    await page.getByRole('button', { name: 'Retour', exact: true }).click();
    await page.getByRole('navigation').getByRole('button', { name: 'Progression', exact: true }).click();
    await expect(main.getByRole('heading', { name: 'Statistiques' })).toBeVisible();
    await reflow();
    await page.screenshot({ path: info.outputPath('progression.png') });
    await page.getByRole('navigation').getByRole('button', { name: /^Aujourd.hui$/ }).click();
    await page.getByRole('button', { name: 'Menu personnel' }).click();
    await page.getByRole('button', { name: 'Profil et réglages' }).click();
    await expect(main.getByRole('heading', { name: 'Raccourcis clavier' })).toBeVisible();
    const off = main.getByRole('group', { name: 'Raccourcis clavier' }).getByRole('button', { name: 'Coupés' });
    await off.click();
    await expect(off).toHaveAttribute('aria-pressed', 'true');
    await main.focus();
    await page.keyboard.press('n');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await reflow();
  });
}
