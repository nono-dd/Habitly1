import { desktopSave, isDesktop } from './desktop.ts';

/** Remet un fichier JSON à la personne : téléchargement, ou dossier Téléchargements sous Windows. */
export async function saveJson(name: string, data: unknown): Promise<void> {
  const text = JSON.stringify(data, null, 2);
  if (isDesktop) {
    await desktopSave(name, text);
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
