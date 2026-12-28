# Hability — Stabilisation 05 : performance et robustesse PWA

Date : 28 décembre 2026 — développement local, sans publication.

## Objectif

Consolider les fonctionnalités existantes, sans augmenter le périmètre. Priorité à la fiabilité des écritures, à la continuité hors ligne et à la progression sur un historique volumineux. Aucun accès au stockage réel de l'utilisateur : mesures et recettes sur données synthétiques isolées.

## 1. Corrections et arbitrages

| ID | Constat | Correction |
|---|---|---|
| PF-01 | Les statistiques recherchaient plusieurs fois les premières journées historiques et reconstruisaient les mêmes observations par paire d'habitudes. | Calcul unique des bornes par instantané et des vecteurs d'observation, réutilisés dans les agrégations. Aucun cache persistant de résultats dérivés. |
| PF-02 | Les changements de période relançaient certains calculs indépendants ; Aujourd'hui regroupait les journaux à répétition. | Mémorisation des agrégations et regroupements, séparation du meilleur historique de série et de la période sélectionnée. Attente des données nécessaires avant d'afficher des compteurs. |
| PF-03 | Une erreur de préchargement pouvait faire échouer le préchargement suivant ou bloquer une ouverture. | Partage de la promesse en cours, nouvelle tentative possible après échec, poursuite des autres préchargements. Pas de préchargement spéculatif en mode économie de données ou réseau 2G détecté ; le précache PWA intégral reste distinct. |
| PF-04 | Une actualisation automatique du service worker pouvait invalider les ressources d'une version encore ouverte. | Mode `prompt` de Vite PWA, sans rechargement ni activation forcée ; `skipWaiting: false`, `clientsClaim: true`. La version installée attend la fermeture de tous les clients de l'ancienne version avant activation. Pas de nouvelle interface de mise à jour. |
| PF-05 | Les éditeurs de tâches et la saisie rapide pouvaient perdre une saisie lors d'un rechargement natif. | Garde `beforeunload` uniquement tant qu'une saisie non enregistrée existe. La confirmation native, quand elle est disponible, n'est pas une sauvegarde de brouillon. |
| PF-06 | L'écran d'erreur promettait indûment que les données étaient intactes. | Message honnête : vérifier les dernières saisies après réouverture, ne pas effacer le stockage. |

Décision : aucun changement de la sémantique des réalisations, quotas, pauses, séries ou suppressions. La PWA doit préserver une session existante plutôt que forcer une mise à jour au milieu d'une saisie. Une nouvelle version peut donc attendre longtemps si l'utilisateur ne ferme jamais ses fenêtres. Une installation initiale doit avoir achevé son précache avant de pouvoir fonctionner hors ligne.

## 2. Mesures reproductibles

`node --experimental-strip-types scripts/benchmark-regularity.mjs` (Node 22+, 30 habitudes, 1 825 jours, 36 500 réalisations, médiane de cinq mesures après échauffement). Mesures prises sur le même poste avant et après modifications, sur des données identiques.

| Calcul | Avant (ms) | Après (ms) | Empreinte avant/après identique |
|---|---:|---:|---|
| Régularité hebdomadaire | 12,18 | 7,14 | b5179ade7f277bb7 |
| Taux par jour de semaine | 53,81 | 2,83 | 33d864df0c7a5514 |
| Calendrier | 62,21 | 2,74 | 03ee8a35269c2df8 |
| Corrélations | 72,28 | 2,96 | 98d9b27db1632c0e |

L'identité des empreintes vérifie l'équivalence sur ce jeu d'essai, pas une preuve générale. Les tests métier complètent ce contrôle. Ce sont des mesures de calcul Node, non des temps de réponse mesurés sur téléphone. Dans le scénario Chromium de 29 200 réalisations (24 habitudes, 5 ans), deux exécutions ont donné environ 1 478–2 131 ms pour l'ouverture d'Aujourd'hui et 328–492 ms pour Progression, sur le poste de test. Ne pas en déduire un SLA. Le build initial atteint 445,59 kB minifiés (144,84 kB gzip), contre 444,75/144,52 à l'étape 04 : légère augmentation assumée pour fiabiliser les parcours, et non optimisation de taille. Le précache de production comprend 45 entrées, 1 127,17 KiB ; le graphique lourd reste chargé séparément.

## 3. Fichiers et vérifications

- `src/lib/regularity.ts`, `regularity.test.ts`, `correlations.ts` : agrégations et test d'équivalence des bornes calculées.
- `src/components/stats/StatsScreen.tsx`, `Today.tsx` : calculs partagés et gestion du chargement.
- `src/components/preparedScreen.ts`, `preparedScreen.test.ts` : préchargement réessayable.
- `src/hooks/useUnsavedGuard.ts`, `src/components/ui/ErrorBoundary.tsx` : protection native et information fiable.
- `vite.config.ts` : cycle de vie de mise à jour PWA.
- `e2e/pwa-robustesse.spec.ts` : quatre parcours Chromium, tous réussis sur build de production ; hors ligne avec nouvelle fenêtre du même profil, chronomètre de cinq minutes traversant un rechargement sans double écriture, mise à jour simulée pendant deux fenêtres ouvertes et sauvegarde de la saisie, historique volumineux.
- Tests unitaires ciblés : 31/31, puis 11/11 (sélections partiellement communes). Build de production réussi. Les résultats détaillés de la recette seront complétés ci-dessous.
- Journaux techniques temporaires : `node_modules/hability-phase5-*.log`.

## 4. Limites et recette finale

- Mise à jour simulée localement avec deux versions de l'index/service worker ; pas de migration testée depuis un déploiement réel configuré en mise à jour automatique.
- Le navigateur peut tuer une application mobile sans déclencher `beforeunload`. Aucun mécanisme ne garantit la récupération des brouillons non sauvegardés, la persistance des données après effacement du profil, le manque de stockage ou l'éviction par le système. Les sauvegardes restent nécessaires.
- Pas de test sur téléphone physique, Safari/iOS, Firefox, ni lecteur d'écran réel. Pas de vérification sur une copie représentative de données personnelles historiques : demander une copie dédiée avant un essai de migration de ce type.
- Aucune publication, installation de dépendance supplémentaire ni modification de données utilisateur réelles. Les références de captures visuelles historiques ne doivent pas être remplacées à l'aveugle : recette des nouveaux écrans à établir séparément.
- Référence technique : https://github.com/vite-pwa/docs/blob/main/guide/auto-update.md (risque de perte de saisies lors d'une mise à jour automatique).
- Étape 06 : recette transversale et qualification des écarts restants, avec distinction entre incohérence du produit, test historique obsolète et vérification manuelle encore nécessaire.

## 5. Contrôles complémentaires

- `npm run typecheck` : terminé sans erreur. Lint ciblé : aucune sortie d'erreur. `git diff --check` : aucune erreur d'espaces sur le périmètre vérifié.
- `e2e/app.ts` : parcours Réussites explicite depuis Progression, conformément à la navigation validée ; l'ancien parcours via le menu pouvait résoudre deux boutons de même nom. `e2e/confidentialite.spec.ts` : filtre sur l'origine exacte du serveur de test, au lieu de supposer `localhost`. Après correction des tests, **2/2** réussis : aucune requête vers un tiers sur les écrans traversés et police locale chargée après rechargement avec blocage des requêtes externes.
- Première tentative de recette élargie interrompue : Chromium était recherché dans le cache vide du sandbox et les tests échouaient avant le début des parcours. Relance avec `PLAYWRIGHT_BROWSERS_PATH` pointant sur le cache local existant et serveur Vite isolé. Cet incident de lancement n'est pas une régression applicative.
- Les tests historiques `bureau.spec.ts` attendent toujours le tableau de l'ancien accueil et `fluidite.spec.ts` l'ancienne bascule de vue. Ce sont des assertions à réviser à la lumière des spécifications actuelles, sans supprimer les exigences métier encore pertinentes (correction d'une journée passée, ordre de liste, retour et défilement). Ne pas remettre le tableau sur Aujourd'hui simplement pour faire passer ces tests. Les échecs ne sont pas tous présumés obsolètes : qualification individuelle en étape 06.

### Priorités de la recette et de la clôture (étape 06)

1. **P0 — données et confidentialité** : reproduire spécifiquement la pause d'un chronomètre privé traversant minuit (limite du journal 02), corrompre volontairement des métadonnées historiques sur une fixture et vérifier la restauration/absence de fuite. Ne jamais utiliser de vraie donnée privée pour les tests.
2. **P1 — exactitude** : cas limites historiques mentionnés au journal 01 (gels de quotas, historique inconnu, unités incompatibles, contribution objectif). Tester aussi une notification refusée par le navigateur : `useReminders.ts` marque actuellement un rappel comme notifié même quand l'affichage a échoué et parse le contenu local sans protection. Le système ne déclenche les rappels que lorsque l'application est ouverte, et cette limite ne doit jamais être masquée par l'interface.
3. **P1 — parcours** : requalifier les anciens tests navigateur selon les écrans actuels, préciser la distinction entre suppression volontaire d'une présentation et régression métier. Conserver les vérifications de clavier, retour, correction rétroactive et de conservation des données.
4. **P2 — finition** : intégrer Archivo depuis une source locale autorisée si elle est disponible, vérifier la lisibilité et les cibles tactiles sur appareils physiques, établir de nouvelles captures de référence après validation du rendu. Pas de nouvelle fonctionnalité.
5. **Condition de publication** : recette automatisée complète sans échec inexpliqué, essai de restauration sur une copie représentative avec sauvegarde, vérification des limites du coffre et des rappels, validation physique. Tant que ces preuves manquent, l'état est « build local stabilisé », pas « prêt à publier ».

### Écart fonctionnel confirmé lors de la recette élargie

**REC-01 (priorité P1, non corrigé à cette étape)** : dans `SettingsScreen.tsx`, les préférences « Habitudes faites » (à leur place, en bas, masquées) et « Liste du jour » (par moment) sont présentées comme concernant Aujourd'hui. `HomeScreen.tsx` (gestion historique) les utilise, mais `Today.tsx` ne consomme ni `useDonePlace` ni `useMoments`. Le test de masquage et celui de regroupement ne peuvent donc pas être considérés comme purement obsolètes. Les exigences DAY-H02/DAY-H06 de la spécification Aujourd'hui et H07 (séparation moment/rappel) doivent guider la correction. Ne pas déduire un nouveau moment personnel du rappel ni oublier une préférence déjà enregistrée. Tester compteurs indépendants du filtre, possibilité de réafficher les terminées, quotas flexibles et chronomètres en cours visibles et non dupliqués. 

- Le test de rappel privé a été adapté à l'accès par menu personnel et au bouton de création du coffre dans le contenu principal (`e2e/notifications.spec.ts`), sans changer les assertions concernant les données affichées. **2/2** réussis : retour vers l'application et rappel générique même coffre verrouillé, sans répétition après rechargement. Ce test simule les API de notification ; il ne garantit pas le comportement de l'OS en arrière-plan.

### Bilan de recette au 28 décembre 2026

- Suite élargie Chromium hors références visuelles : **56/80** réussis au premier passage (6,1 min). Deux tests de confidentialité et un test de notification privée ont ensuite réussi après correction des seuls parcours de test : **59/80** cumulés sur le même build, 21 cas restant à qualifier ou corriger. Les quatre tests PWA, distincts de ces 80, ont tous réussi après correction de la synchronisation d'une case asynchrone : **63/84** vérifiés au total, sans compter deux fois les relances.
- La suite Vitest complète n'a pas fourni de résultat final exploitable dans le délai de recette et a été arrêtée après environ sept minutes ; ne pas extrapoler à partir des tests ciblés. Les derniers résultats complets connus restent ceux du journal 04. Relancer en étape 06 avec `node node_modules/vitest/vitest.mjs run --maxWorkers=2 --reporter=dot` pour obtenir une progression explicite, sans Chromium en parallèle.
- Les 21 cas restants concernent principalement la grille d'accueil historique, la fluidité et les repères, les préférences, et les retours/formulaires. Les erreurs de locators n'établissent pas nécessairement une régression métier. REC-01 en est cependant une confirmée ; il faut conserver le niveau d'exigence et ne pas neutraliser les anciens tests sans un remplacement pertinent.
- Verdict : **étape 05 terminée pour ses quatre scénarios dédiés, recette générale non terminée**. La release reste bloquée tant que les écarts ouverts ne sont pas résolus ou explicitement justifiés. Aucun commit ni déploiement.
