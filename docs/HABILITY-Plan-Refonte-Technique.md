# Hability — Plan de refonte technique

**Date :** 27 décembre 2026  
**Statut :** stratégie de travail ; intégration des fondations graphiques commencée. Les spécifications HABILITY-01 à 06 priment sur l'ancien comportement et les exemples de maquettes. L'application actuelle reste la base du projet, et non un prototype à jeter.

## 1. État initial constaté

- React 19, TypeScript strict, Vite, Tailwind 4, Dexie 4 (IndexedDB), date-fns, Recharts ; PWA, pas de backend, pas de compte utilisateur. Conserver cette architecture pour la refonte.
- `src/db/db.ts` : schéma Dexie version 5, base `habit-tracker`, tables ordinaires, coffre privé et copies automatiques. Ne pas renommer la base, les clés localStorage, l'origine de stockage ou les identifiants. Le changement de nom affiché de l'application n'est pas un changement de stockage.
- `src/lib/` couvre la logique pure : fréquence, habitudes, séries, pauses, objectifs, calculs et validation ; `src/hooks/` porte les écritures, lectures réactives, sauvegardes et actions asynchrones ; `src/components/` porte l'interface. Réutiliser ces frontières.
- `src/App.tsx` orchestre tous les écrans et les retours, avec chargement différé et garde des brouillons. Ne pas casser les routes de retour, ni démonter les écrans sensibles de manière incohérente.
- Les cinq fréquences, les modes de suivi, les pauses, les notes, des cibles figées par log, les historiques de fréquence, l'archivage et les objectifs sont déjà partiellement présents. Les règles nouvelles demandent une évolution, pas une réécriture aveugle de ces fonctions.
- Le module des tâches ponctuelles ne dispose pas encore de table ou de modèle autonome dans le schéma version 5.
- Le coffre existe : son schéma, son format de sauvegarde et ses anciennes données sont à préserver jusqu'à une migration distincte, contrôlée et testée.
- Le design actif est importé depuis `design-system/tokens.css` et `base.css`. La police DM Sans est auto-hébergée ; les nouveaux CSS externes ne doivent pas être importés en bloc. Les logos et les références Hability sont les sources de la nouvelle identité.
- **Référence de départ vérifiée avant modification :** `npm run typecheck` réussi ; `npm test` : 75 fichiers, 959 tests passés. Captures visuelles Playwright existantes basées sur l'ancienne identité, à conserver comme référence historique jusqu'à validation des nouveaux écrans.

## 2. Stratégie de réalisation par lots

| Lot | Objectif | Travail technique | Condition de sortie |
|---|---|---|---|
| L0 — Fondations graphiques | Installer l'identité sans toucher à la logique | Titres, logos fournis, police locale (Archivo avec licence lorsqu'elle est disponible), un registre de jetons actif avec rôles clair/sombre, primitives de formulaire et d'action, focus et mouvement réduit. Préserver les couleurs personnalisées enregistrées jusqu'à L2. | Build, tests de composants, rendu responsive et contrastes. |
| L1 — Intégrité et historique | Stabiliser le moteur avant les nouveaux écrans | Examiner `habitHistory.ts`, `tracking.ts`, `frequency.ts`, `streaks.ts`, `dayState.ts`, `useHabits.ts` ; versionner les configurations, préserver l'historique incomplet, appliquer les règles P-01 à P-07 et la gestion de l'archive/suppression. | Cas d'acceptation de HABILITY-01 sur anciennes et nouvelles données ; sauvegarde/restauration testées. |
| L2 — Habitudes | Refaire le suivi quotidien et la gestion | Formulaires progressifs, carte à remplissage, actions rapides enregistrées, états et chronomètre. Séparer suivi, détails et gestion ; préserver les anciens parcours utiles jusqu'à leur remplacement. | Tests sur les quatre modes et cinq fréquences, erreurs d'écriture, 320/390 px et ordinateur. |
| L3 — Tâches ponctuelles | Ajouter la petite liste autonome | Nouvelle table et services dédiés, version de schéma additive ; tâche datée ou sans date, titre, note, réalisation/réouverture, historique. Etendre sauvegardes, restauration, démonstration et tests. | Aucun effet sur le calcul des habitudes et objectifs ; intégrité des sauvegardes anciennes et nouvelles. |
| L4 — Objectifs personnels | Aligner les méthodes et liens sur HABILITY-02 | Conserver les identifiants et données existants ; expliciter les sources de progression ; traiter clôture, résultat, historique, retrait d'une habitude liée. Adapter les cartes et formulaires. | Tests de calcul par méthode, liens, modification et suppression sans perte silencieuse. |
| L5 — Aujourd'hui et navigation | Assembler les parcours | Trois destinations (Aujourd'hui, Objectifs, Progression), création globale accessible, menu personnel, compteurs indépendants, quotas séparés et résumés. Migrer progressivement les vues secondaires existantes, sans rendre les données anciennes inaccessibles. | Tests mobiles/ordinateur, navigation clavier et retour, brouillons, accès aux actions essentielles. |
| L6 — Progression | Donner des chiffres compréhensibles et fiables | Agréger depuis le moteur commun, fenêtres de dates closes/quota évaluable, taux et efforts distincts, historique et séries/badges secondaires. | Tous les résultats reproductibles, aucune réussite inventée ni donnée non renseignée implicitement assimilée à zéro. |
| L7 — Profil, réglages et confidentialité | Intégrer la porte du coffre et les fonctions de confidentialité | Le menu ne connaît et n'affiche aucun état privé ; vérifier minuteurs, notifications, stockage de métadonnées, verrouillage, backups privés et transferts. Ne pas introduire de nouveaux paramètres crypto sans validation spécifique. | Tests de non-divulgation, anciens coffres déverrouillables, échecs de sauvegarde/restore sans destruction. |
| L8 — Recette et livraison | Vérifier l'ensemble de l'application | Tests fonctionnels, de régression, accessibilité, hors ligne, performance, migrations et revue des captures. Corrections ciblées. | Critères d'acceptation des six spécifications vérifiés ; aucune perte de données connue ; limitations résiduelles explicites. |

L1 précède les intégrations métier pour éviter d'encoder les anciennes règles dans la nouvelle interface. Les sauvegardes publiques et privées doivent rester séparées ; aucune donnée du coffre ne doit sortir dans un agrégat, message, journal, sauvegarde publique ou notification identifiable. Le menu personnel peut être intégré avant L7 visuellement, mais les garanties de verrouillage et non-divulgation doivent être vérifiées avant son activation comme accès principal.

## 3. Règles de migration et de développement

1. Ne pas toucher aux données du navigateur de l'utilisateur pour les essais. Utiliser les contextes isolés de Playwright et fake-indexeddb dans Vitest. Ne pas ouvrir/initialiser un coffre personnel réel.
2. Avant un changement de schéma, figer des fixtures représentatives des versions existantes : dates, fréquence, cibles anciennes ou connues, routines, objectifs, archives, journal et coffre (données fictives). Tester tout parcours ancien → nouveau, export → import, erreur → reprise.
3. Eviter un changement de schéma destructif ; ajouter des champs/tables avec une interprétation définie des champs manquants. Sauvegarder avant une opération susceptible d'effacer des données, préserver les sauvegardes antérieures et documenter une procédure de retour. Ne pas déduire une ancienne cible inconnue de la cible actuelle.
4. Les règles métier sont testées à part des composants. L'interface doit distinguer état enregistré et saisie/écriture en cours. Ne pas valider une suppression partielle, compter deux sessions ou créer des résultats optimistes artificiels.
5. Exécuter `npm run typecheck`, `npm test`, `npm run build` et des tests Playwright pertinents par lot ; réexaminer les snapshots lors d'une refonte voulue, sans les remplacer aveuglément.
6. En cas de différence entre un comportement ancien et une décision validée, ajouter un nouveau cas de test explicite avant de modifier le calcul. Ne pas changer les tests uniquement pour les faire passer.

## 4. Journal du premier lot (L0)

Le premier incrément installe les trois SVG fournis dans `public/brand/`, harmonise les surfaces, textes, bordures et rôles des boutons dans le fichier Tailwind déjà importé, adapte le rail latéral et le bouton de création mobile, affiche le mot-symbole sur le rail et en onboarding et renomme l'application affichée et son manifeste PWA. Le bleu nuit de création et le bleu élan de validation restent constants dans les deux thèmes.

Le schéma Dexie, les identifiants de stockage, les données des habitudes, la logique métier et les liens de navigation restent inchangés dans cet incrément. La navigation française et la création contextuelle actuelles ne sont pas encore la navigation à trois destinations / création globale définitive. Les icônes carrées PWA existantes et l'ancienne police locale DM Sans sont provisoirement conservées : Archivo doit être intégrée avec ses fichiers de police et sa licence, sans import CDN. Les anciennes références visuelles ne sont pas mises à jour tant que les vues définitives ne sont pas intégrées et inspectées.

Tests ajoutés : `e2e/brand.spec.ts` (mobile et ordinateur, thèmes clair et sombre, lecture du logo, rôles de création/validation, bouton atteignable). La vérification de l'interface ne remplace pas les tests sur appareils physiques et avec lecteur d'écran.

**Résultats du premier incrément :** typecheck et build de production réussis ; 87 tests React ciblés réussis après modification ; 25 tests Playwright réussis (identité, mise en page et création), sur Chromium local et serveur isolé. La suite complète de 959 tests constitue la référence avant modification ; une relance après modification est restée sans résultat exploitable et a été interrompue ; elle reste à valider avant de clôturer L0. Aucun test sur téléphone physique ni avec un lecteur d'écran ; aucune migration ni écriture dans les données personnelles. Les instantanés visuels historiques n'ont pas été régénérés.

## 5. Journal L1 — incrément 01 : verdict historique et quotas

**27 décembre 2026.** Deux écarts sont confirmés dans la base de code : `isDayComplete` privilégiait le mode actuel BOOLEAN même lorsqu'une cible quantitative historique existait (TECH-01) ; `expectedDays` neutralisait les attentes non réalisées d'une période de quota interrompue, contrairement à P-05. Le premier a été corrigé dans le moteur utilisé par l'application ; le second est traité d'abord dans une fonction pure, sans activer un nouveau calcul partiel dans l'interface.

| Exigence | Résultat de l'incrément | Reste à réaliser |
|---|---|---|
| TECH-01, AT-05, RM-H03 | La cible enregistrée prime sur le mode courant. Test public Dexie, test privé avec déchiffrement de données fictives et tests unitaires multi-modes. | Conserver aussi la configuration complète (unités, étapes et mode) et sécuriser les corrections depuis les écrans. |
| AT-04, RM-H02 | Zéro explicite et note seule ne sont pas une réussite. Une routine vide ne valide plus un journal à zéro. Les anciennes coches booléennes encodées par présence de log sont conservées. | Représenter explicitement la saisie et le mode historiques avec le futur modèle, sans réinterpréter le format historique. |
| AT-06 | Correction d'une valeur à zéro avec note : la cible déjà présente est conservée. | Historiser les unités, les cibles et les changements sans journal. |
| AT-10, AT-11, AT-13, AT-23 à AT-28, AT-36 à AT-38 | `src/lib/quotaEvaluation.ts` : semaine civile lundi-dimanche, mois civil, plafonnement S01 puis P-05, arrondi des demis vers le haut, bonus séparés, maintien d'une cible déjà satisfaite, taux final uniquement à la clôture. Cas limites testés en pur. | Raccorder l'éligibilité historique réelle et les agrégats, sans créer des échecs datés arbitrairement ; règles des séries/gels et transitions en cours de période. |
| P-07 | Le nouvel évaluateur accepte les faits inconnus et renvoie un taux indisponible si les informations nécessaires manquent. | Faire remonter les données historiques incomplètes jusqu'à l'évaluateur. Le code existant des journaux sans cible garde temporairement son repli hérité sur la cible actuelle ; `targetToFreeze` reste à revoir. |

**Limites :** aucun changement de schéma ni migration, aucun accès à la base personnelle, aucun changement d'écran, aucune modification des badges acquis. Les quotas affichés dans les anciens écrans utilisent encore l'ancien calcul : l'évaluateur nouveau n'est pas encore raccordé à `expectedDays`, `periodCount`, les séries ou les agrégats. Les changements de fréquence au milieu d'une période et la distinction historique pause/journée passée restent à traiter. Ne pas déclarer les cas d'acceptation complets uniquement parce que la formule pure passe.

**Preuves :** 7 échecs reproduits avant correction (tests de verdict, public et privé) ; 225 tests sur 9 fichiers passent après correction ; `npm run typecheck` et `npm run build` réussis. La suite complète a ensuite réussi avec `node node_modules/vitest/vitest.mjs run --maxWorkers=2 --reporter=dot` : **77 fichiers, 990 tests passés**, 240,53 s. La limitation du nombre de processus a permis de terminer le contrôle global de L0 et L1-01. Le build conserve les avertissements de taille de chunk et de données Browserslist ; Vitest émet des avertissements `act(...)` dans certains tests React, sans échec. La recette fonctionnelle de L1 reste ouverte.
