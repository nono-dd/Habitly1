import { test, expect } from '@playwright/test';
import { ouvrir, ouvrirFiche } from './app.ts';

for (const width of [320,1280]) {
  test('Suppression et écrans secondaires à '+width,async({page},info)=>{
    await page.setViewportSize({width,height:800});
    await ouvrir(page);
    await page.evaluate(async()=>{
      const db=await new Promise<IDBDatabase>((resolve,reject)=>{
        const req=indexedDB.open('habit-tracker');
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
      const tx=db.transaction('goals','readwrite');
      tx.objectStore('goals').put({id:'linked',title:'Objectif lié',description:'',category:'',priority:'medium',startDate:'2026-08-01',targetDate:'2026-12-31',createdAt:'2026-08-01',status:'active',tracking:{type:'QUALITATIVE',habitId:'h0'}});
      await new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)});
      db.close();
    });
    await ouvrirFiche(page,'Habitude 1');
    await page.getByRole('button',{name:'Options de l’habitude'}).click();
    await page.getByRole('dialog').getByRole('button',{name:'Supprimer',exact:true}).click();
    const dialog=page.getByRole('alertdialog');
    await expect(dialog).toContainText('Objectif lié');
    await expect(dialog.getByRole('button',{name:'Annuler'})).toBeFocused();
    await page.screenshot({path:info.outputPath('confirmation.png')});
    await dialog.getByRole('button',{name:'Supprimer',exact:true}).click();
    const nav=page.getByRole('navigation');
    await nav.getByRole('button',{name:'Objectifs',exact:true}).click();
    await expect(page.getByRole('button',{name:/^Objectif lié/})).toBeVisible();
    await page.screenshot({path:info.outputPath('objectifs.png')});
    await page.getByRole('button',{name:/^Objectif lié/}).click();
    await expect(page.getByText(/Une habitude liée a été supprimée/)).toBeVisible();
    await page.getByRole('button',{name:'Options de l’objectif'}).click();
    await page.getByRole('dialog').getByRole('button',{name:'Supprimer',exact:true}).click();
    await page.getByRole('alertdialog').getByRole('button',{name:'Supprimer',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Objectifs',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:/^Objectif lié/})).toHaveCount(0);
    await nav.getByRole('button',{name:'Progression',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Progression'})).toBeVisible();
    await page.screenshot({path:info.outputPath('progression.png')});
  });
}
