import { invoke, isTauri } from '@tauri-apps/api/core';

/**
 * Ce que l'app Windows (src-tauri) offre en plus du navigateur. Seul fichier à lui
 * parler : ailleurs, l'app ignore où elle tourne, sauf par `isDesktop`.
 */
export const isDesktop = isTauri();

export const desktopNotify = (title: string, body = '') => invoke<void>('notify', { title, body });

/** Dans Téléchargements, sans remplacer un fichier du même nom ; rend le nom donné. */
export const desktopSave = (name: string, contents: string) => invoke<string>('save_backup', { name, contents });

export const desktopAutostart = () => invoke<boolean>('autostart');
export const setDesktopAutostart = (on: boolean) => invoke<void>('set_autostart', { on });
