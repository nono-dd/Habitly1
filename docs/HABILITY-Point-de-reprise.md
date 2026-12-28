# Hability — point de reprise

Date : 28 décembre 2026.

## État conservé

- Code source React/TypeScript, base IndexedDB/Dexie, configuration Vite/PWA et fichiers de verrouillage des dépendances.
- Design system, actifs graphiques, spécifications et six journaux de stabilisation.
- Tests unitaires et Playwright, build local `dist/` et lanceur Windows `Lancer-Hability.cmd`.
- Aucun déploiement public ni modification du stockage personnel du navigateur.

## Redémarrage sur Windows

1. Extraire la sauvegarde dans un nouveau dossier si une restauration est nécessaire.
2. Installer les dépendances avec `npm ci` si elles ne sont pas présentes.
3. Lancer `npm run build` pour reconstruire le build, ou utiliser le build déjà conservé.
4. Double-cliquer sur `Lancer-Hability.cmd` et garder la fenêtre ouverte. Adresse : http://127.0.0.1:4173/.

## Derniers résultats et travaux ouverts

Voir `HABILITY-Stabilisation-06-Recette.md` : 121 tests ciblés distincts et 23 parcours Chromium réussis (dont un scénario volumineux relancé). Build, typecheck et lint ciblé réussis. La suite générale reste à exécuter et 19 anciens parcours restent à qualifier ; vérifier aussi l'arrêt automatique des chronomètres en cas d'erreur, le focus, et la recette physique.

Ce point de reprise n'est pas une certification de publication. Les données utilisateur résident dans le navigateur : exporter séparément les sauvegardes publique et privée depuis Hability si l'on souhaite conserver aussi ces données. L'archive du projet ne les contient pas.
