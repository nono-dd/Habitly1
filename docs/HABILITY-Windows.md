# Hability pour Windows

Même app que sur le web, dans une fenêtre Windows, avec [Tauri 2](https://v2.tauri.app). Le programme est dans `src-tauri/` ; `src/lib/desktop.ts` est le seul fichier de l'app à lui parler.

## Ce qui change par rapport au web

| Sujet | Sous Windows |
|---|---|
| Rappels | Notifications Windows, même fenêtre fermée, tant que l'app reste près de l'horloge. Cliquer dessus ouvre Hability. |
| Croix de la fenêtre | Cache la fenêtre. Pour quitter : clic droit sur l'icône, « Quitter ». |
| Démarrer avec Windows | Réglages, éteint au départ. L'app s'ouvre alors cachée (`--cachee`). |
| Fin d'une séance | Notification si la fenêtre n'est pas au premier plan. |
| Sauvegarde | Écrite dans Téléchargements, sans jamais remplacer un fichier. |
| Hors ligne | Les fichiers sont dans le programme : pas de service worker (`--mode windows`). |

Ordinateur éteint ou app quittée à l'heure dite : le rappel arrive à la prochaine ouverture du même jour, si l'habitude n'est pas faite.

## Commandes

Il faut Rust et les outils C++ de Microsoft (Build Tools avec le SDK Windows).

- `npm run windows` : lancer en développement.
- `npm run windows:installer` : créer l'installateur dans `src-tauri/target/release/bundle/nsis/`.

## À ne pas changer

- **`identifier` (`fr.hability.app`) et l'adresse interne (`http://tauri.localhost`)** : les données y sont attachées. Les changer ferait repartir l'app vide.
- Les données sont séparées de celles du navigateur. Pour les reprendre : exporter dans l'ancienne version, importer dans la nouvelle. L'espace privé a sa propre sauvegarde.

## Pas encore fait

- Mise à jour automatique : on installe la nouvelle version par-dessus.
- Signature du programme : Windows peut afficher un avertissement à l'installation.
