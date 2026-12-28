import { test, expect } from '@playwright/test';
import { ouvrir } from './app.ts';
import { deriveKey, generateSalt, saltToBase64, createVerifier, encryptJson } from '../src/lib/vaultCrypto.ts';
import { buildPrivateVaultBackup } from '../src/lib/privateBackup.ts';

test('une restauration privée vérifie le secret avant de remplacer le coffre', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await ouvrir(page);
  const salt = generateSalt();
  const key = await deriveKey('sauvegarde-test', salt);
  const vault = {id:'default' as const,salt:saltToBase64(salt),verifier:await createVerifier(key)};
  const entry = {id:'note-test',createdAt:'2026-08-12T12:00:00Z',...await encryptJson(key,{text:'Note restaurée de test'})};
  const file = buildPrivateVaultBackup(vault,[],[],[entry]);
  await page.getByRole('button',{name:'Menu personnel'}).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Espace privé', exact: true }).click();
  await page.getByRole('button',{name:'Importer une sauvegarde'}).click();
  await page.locator('input[type=file]').setInputFiles({name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  const dialog = page.getByRole('alertdialog');
  const password = dialog.getByLabel('Secret de la sauvegarde');
  const replace = dialog.getByRole('button',{name:'Remplacer'});
  await expect(replace).toBeDisabled();
  await password.fill('incorrect');
  await replace.click();
  await expect(dialog.getByText(/[Ss]ecret.*(incorrect|pas le bon)/)).toBeVisible();
  const count = await page.evaluate(async () => {
    const base = await new Promise<IDBDatabase>((resolve,reject) => { const r = indexedDB.open('habit-tracker'); r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error); });
    return new Promise<number>((resolve,reject) => { const r = base.transaction('vault').objectStore('vault').count(); r.onsuccess=()=>{base.close();resolve(r.result);};r.onerror=()=>reject(r.error); });
  });
  expect(count).toBe(0);
  await password.fill('sauvegarde-test');
  await replace.click();
  await expect(page.getByRole('button',{name:'Ouvrir',exact:true})).toBeVisible();
  await page.getByRole('textbox',{name:'Ton secret'}).fill('sauvegarde-test');
  await page.getByRole('button',{name:'Ouvrir',exact:true}).click();
  await page.getByRole('button',{name:'Journal'}).click();
  await expect(page.getByText('Note restaurée de test')).toBeVisible();
});
