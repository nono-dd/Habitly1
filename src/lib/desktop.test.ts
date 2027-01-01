import { beforeEach, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn(async (command: string) => (command === 'save_backup' ? 'x.json' : undefined)));
const native = vi.hoisted(() => ({ on: true }));
vi.mock('@tauri-apps/api/core', () => ({ invoke, isTauri: () => native.on }));

beforeEach(() => {
  invoke.mockClear();
  native.on = true;
  vi.resetModules();
});

it('sous Windows, le rappel passe par le système, sans demander au navigateur', async () => {
  const { canNotify, requestReminderPermission, showNotification } = await import('./notify.ts');
  expect(canNotify()).toBe(true);
  expect(await requestReminderPermission()).toBe(true);
  await showNotification('Lire', { body: 'C’est l’heure.', tag: 'h@2027-01-01' });
  expect(invoke).toHaveBeenCalledExactlyOnceWith('notify', { title: 'Lire', body: 'C’est l’heure.' });
});

it('sous Windows, un rappel privé reste sans détail', async () => {
  const { showNotification } = await import('./notify.ts');
  await showNotification('Rappel', { tag: 'x' });
  expect(invoke).toHaveBeenCalledExactlyOnceWith('notify', { title: 'Rappel', body: '' });
});

it('sous Windows, la sauvegarde est confiée au programme, et un refus remonte', async () => {
  const { saveJson } = await import('./saveJson.ts');
  await saveJson('notes-2027-01-01.json', { a: 1 });
  expect(invoke).toHaveBeenCalledExactlyOnceWith('save_backup', { name: 'notes-2027-01-01.json', contents: '{\n  "a": 1\n}' });
  invoke.mockRejectedValueOnce(new Error('disque plein'));
  await expect(saveJson('notes-2027-01-01.json', {})).rejects.toThrow('disque plein');
});

it('dans un navigateur, rien ne part vers le programme Windows', async () => {
  native.on = false;
  const { canNotify, requestReminderPermission } = await import('./notify.ts');
  expect(canNotify()).toBe(false); // Node : pas de Notification
  expect(await requestReminderPermission()).toBe(false);
  expect(invoke).not.toHaveBeenCalled();
});
