# Hability — Journal de stabilisation, étape 01

Date de travail : 27 décembre 2026. Périmètre : cohérence des règles métier et des écrans existants, sans ajout de module ni migration des données. Ce journal complète `HABILITY-Consolidation-critique.md` ; il ne remplace pas les spécifications fonctionnelles validées.

## 1. Point de départ

Progression utilise déjà `regularity.ts` et l'évaluateur des quotas de `quotaEvaluation.ts`. Des chemins hérités utilisaient encore `expectedDays` (jours manqués artificiellement placés en fin de période, neutralisation de toute période interrompue), `periodCount` (quota brut, logs futurs inclus) et le verdict calculé à partir du suivi courant. On pouvait donc obtenir des chiffres divergents sur Aujourd'hui, le détail, le récapitulatif ou les rappels.

## 2. Règles retenues

| Identifiant | Règle | Conséquence |
|---|---|---|
| COH-01 | Un quota flexible se juge par période civile. | Pas de faux échec quotidien, ni de faux taux journalier. |
| COH-02 | Utiliser le quota ajusté de l'évaluateur central. | Création/pause/fin, mois courts et bonus suivent P-02/P-05. |
| COH-03 | Une période non close ne produit pas un taux définitif. | Les bilans excluent aujourd'hui et les périodes ouvertes. Les séries peuvent créditer des efforts effectués, sans sanction avant clôture. |
| COH-04 | Une réalisation non reconstructible n'est ni un succès ni un échec. | Ne jamais extrapoler une cible ancienne depuis la cible actuelle. |
| COH-05 | Les jours fixes non attendus et en pause restent neutres. | L'activité enregistrée reste dans l'historique ; elle ne fait pas progresser la série ou le taux. |
| COH-06 | Les corrélations journalières se limitent aux jours fixes fermés et comparables. | Aucun lien déduit de l'absence de séance d'une habitude flexible. |
| COH-07 | Un taux hebdomadaire/mensuel/annuel n'intègre que les périodes entières contenues dans la fenêtre. | Pas de redistribution fictive de quotas entre deux mois, par exemple. |

## 3. Journal des modifications

1. Inventaire des consommateurs des calculs historiques et lecture des tests existants.
2. `src/lib/streaks.ts` : `periodCount` utilise `quotaFor`, avec date de référence explicite, quota ajusté et valeur nulle si non reconstructible ; `describePeriod` traite les périodes neutralisées. `expectedDays` est limité aux attentes fixes. Séries fixes, relevé récent et badge de reprise alignés sur les jours/quotas réellement attendus. Le relevé compte les périodes closes sans découper arbitrairement une période pour tenir dans 14 attentes. La reprise ne sanctionne que les périodes closes entièrement comprises entre deux saisies.
3. `src/lib/stats.ts` : anciens agrégateurs délèguent aux calculs de `regularity.ts` ; le jour courant est exclu des taux définitifs ; `judge` n'invente pas un verdict historique.
4. `src/lib/weeklyRecap.ts` : taux hebdomadaire obtenu par `regularity`, comme l'écran Progression.
5. `src/lib/yearRecap.ts` : distingue activité enregistrée, taux définitifs et jours parfaits. Les taux des mois et habitudes utilisent le même service ; les logs futurs ne contribuent pas aux quantités affichées.
6. `src/lib/dayState.ts`, `src/lib/color.ts`, `src/lib/heatmap.ts` : états partiel et historique incomplet explicites ; intensité calculée à partir de la cible et du suivi datés, sans valoriser un résultat inconnu.
7. `src/components/checkin/HomeScreen.tsx` et `src/lib/reminders.ts` : affichage de gestion et rappels raccordés au quota ajusté. Le compteur journalier de gestion exclut les attentes flexibles et les verdicts inconnus.
8. `src/lib/correlations.ts` : jours clos, fréquences historiques fixes, résultats connus.
9. Mise à jour des tests qui décrivaient les anciennes règles (cible historique explicitée dans les fixtures lorsque connue). Ajout de cas de non-régression pour les scénarios inter-écrans.
10. `src/lib/habitMemo.ts` et son test : la signature du cache intègre les versions de suivi, les périodes d'archivage et le marqueur historique incertain. Une modification de ces données invalide les séries et la grille mémorisées.
11. `src/components/stats/StatsScreen.tsx`, `src/lib/activity.ts`, `src/components/checkin/HabitTable.tsx` : compteurs d'accomplissements fondés sur des résultats vérifiables, libellé explicite dans le fil d'activité et avancement partiel du tableau calculé avec la cible datée. `src/lib/challenges.ts` : une saisie future importée ne compte pas pour un défi aujourd'hui.

## 4. Vérification et reproduction

Les commandes sont à lancer depuis la racine du dépôt ; utiliser les installations existantes. Ne pas remettre à zéro le worktree : les modifications des étapes précédentes sont intentionnelles.

```powershell
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Premier passage ciblé : 159 tests, 131 réussis et 28 échecs. Ces écarts ont permis de repérer les assertions qui reposaient sur les anciennes conventions et les fixtures numériques sans cible. Les résultats finaux seront ajoutés ci-dessous après vérification ; ne pas considérer ce premier passage comme une validation.

## 5. Points de vigilance et reprise

- Ne pas modifier rétroactivement les données déjà enregistrées pour rendre un taux calculable. Les anciens résultats sans cible/version restent incertains ; une correction historique explicite demeure possible.
- Les anciennes données privées et leur rappel générique ont des métadonnées volontairement réduites tant que l'espace est verrouillé. Ne pas mettre en clair davantage d'informations pour améliorer un rappel.
- Les badges déjà attribués ne sont pas supprimés par cette étape. Le total d'activité et les règles d'attribution des badges ne doivent pas être confondus avec le taux de régularité.
- Vérifier spécifiquement les gels de quotas à la clôture d'une période, le rendu des états partiel/inconnu sur téléphone et la correction rétroactive.
- Les défis sont un cumul indépendant de réalisations et non un taux de régularité. Leur statut en cas d'historique incomplet, le traitement des unités historiques incompatibles dans le total annuel, et l'indication simultanée d'un gel et d'un résultat partiel restent des points à contrôler. Un taux de 100 % sur les seules données connues ne prouve pas nécessairement que toute la journée était parfaite si certaines données sont inconnues. Ces améliorations ne sont pas déclarées terminées.
- Suite recommandée : terminer les contrôles d'intégrité et de suppression/restauration (habitudes, objectifs dérivés, tâches, liens, notes privées orphelines), puis audit de parcours et accessibilité. Ne pas étendre le périmètre fonctionnel avant les tests de non-régression.

## 6. État de validation

- Suite complète intermédiaire : 999 / 1 003 tests réussis (77 fichiers sur 80), quatre assertions héritées identifiées dans `useHabits.db.test.ts`, `stats.test.ts`, `HomeScreen.test.tsx`. Les quatre ont été traitées explicitement : historique sans cible incertain, quota initial proratisé, absence de jours obligatoires pour un quota flexible.
- Reprise ciblée : **148 / 148** tests réussis sur huit fichiers.
- Dernière suite ciblée : **278 / 278** tests réussis sur 17 fichiers, incluant `coherence.test.ts` (3 scénarios) et les quatre assertions précédentes, ainsi que l'invalidation du cache.
- Build de production final : réussi, génération du service worker, entrée JavaScript minifiée 438,68 kB. Avertissement non bloquant sur la base Browserslist ancienne ; aucun changement de dépendance pendant la stabilisation.
- Suite complète finale : **1 007 / 1 007** tests réussis, 81 fichiers (218,90 s). Les avertissements React `act(...)` des tests existants ne sont pas des échecs. Cette suite inclut les quatre tests ajoutés à l'étape.
- Premier passage Chromium : 13 / 16 réussis. Trois parcours utilisaient des sélecteurs d'avant la nouvelle navigation. Correction de `e2e/app.ts` (bouton Activité) et `e2e/pause.spec.ts` (entrée Gérer, ouverture de la carte réellement visible). Les assertions de comportement et de dimensions sont conservées.
- Deuxième passage Chromium : 11 / 12 réussis ; toutes les cibles tactiles mesurées ont passé le test. Le dernier parcours de pause est relancé avec un sélecteur accessible qui ne cible plus l'écran Aujourd'hui masqué.
- Dernier passage Chromium : **16 / 16 tests réussis (15,4 s)**, couvrant les écrans secondaires et la suppression, les cibles tactiles sur téléphone et tablette simulés, la pause et le rattrapage, les tâches ponctuelles, l'historique et l'espace privé. La navigation après une pause revient à Aujourd'hui ; le test rouvre donc « Gérer » pour reprendre l'habitude. La conservation du contexte de navigation reste une piste UX pour l'étape suivante.
- Limites : tests navigateur ciblés (Chromium), pas de validation sur un téléphone physique, de parcours avec lecteur d'écran ni de certification complète d'accessibilité. Aucun changement de dépendances.

Les commandes de test ont utilisé exclusivement le build local et des contextes de navigateur isolés avec des données de test. Pas de migration, de déploiement, de commit ou de modification intentionnelle des données personnelles. Les journaux bruts sont temporaires (`node_modules/hability-phase1-*.log`) ; ce document est la référence durable.
