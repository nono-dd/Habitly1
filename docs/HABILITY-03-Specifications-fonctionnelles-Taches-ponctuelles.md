# Hability — Module 03 : Tâches ponctuelles

**Version :** 0.1 — décisions T01 à T11 approuvées ; précisions opérationnelles à relire  
**Date :** 26 décembre 2026  
**Périmètre :** comportements fonctionnels et intégration ; aucune refonte du code ni décision de schéma physique.  
**Dépendances :** [Habitudes v0.2](HABILITY-01-Specifications-fonctionnelles-Habitudes.md), [Objectifs v0.2](HABILITY-02-Specifications-fonctionnelles-Objectifs.md), futur module Aujourd'hui, sauvegardes et Confidentialité.

## 0. Vision et décisions approuvées

Hability aide le grand public à se développer personnellement à travers ses habitudes et ses objectifs. La liste de tâches est un complément utilitaire : noter une action ponctuelle, la retrouver, la terminer. Elle ne constitue pas un système de gestion de projets.

| Concept | Exemple | Signification |
|---|---|---|
| Habitude | Réviser l'anglais 30 minutes par jour | Comportement récurrent suivi selon sa fréquence et ses règles. |
| Objectif | Obtenir 850 points au TOEIC | Résultat personnel avec une méthode de suivi. |
| Étape | Terminer la préparation au TOEIC | Jalon interne d'un objectif, non dupliqué automatiquement. |
| Tâche | Acheter un livre de préparation | Action ponctuelle, indépendamment d'une série ou d'un résultat d'objectif. |

| ID | Décision approuvée | Sections |
|---|---|---|
| T01 | Module de tâches indépendant des habitudes et objectifs. | 1, 5 |
| T02 | Intégration dans Aujourd'hui, sans nouvel onglet principal. | 3 |
| T03 | Création rapide à partir d'un intitulé seul. | 1 |
| T04 | Aujourd'hui par défaut, date future ou aucune date. | 1, 2 |
| T05 | Conserver les tâches non terminées sans déplacer leur date automatiquement. | 2 |
| T06 | Valider, rouvrir, modifier et supprimer une tâche. | 4 |
| T07 | Note facultative. | 1, 4 |
| T08 | Historique simple des tâches terminées. | 3, 4 |
| T09 | Indicateurs distincts des habitudes et objectifs. | 5 |
| T10 | Persistance hors ligne, sauvegarde et restauration. | 6 |
| T11 | Écarter les fonctionnalités avancées de gestion de projets. | 7 |

Ces décisions ont été explicitement approuvées. Les précisions de présentation, de calendrier, de traçabilité et de restauration ci-dessous sont des propositions opérationnelles dérivées, à relire avant développement ; les questions transversales figurent en section 9.

## 1. Création et configuration

### 1.1. Parcours de création

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| TASK-C01 | Ajouter une tâche depuis la section Tâches en saisissant un intitulé seul. | « Aller au supermarché » est enregistré sans ouvrir un formulaire avancé. |
| TASK-C02 | Proposer Aujourd'hui comme date prévue initiale lors d'une création depuis Aujourd'hui. | En validant uniquement le texte, la tâche apparaît dans les tâches à faire du jour. |
| TASK-C03 | Permettre de choisir une date future ou Sans date. | La tâche est enregistrée dans le groupe correspondant et ne s'ajoute pas automatiquement aux attentes du jour. |
| TASK-C04 | Saisir ou modifier une note facultative. | Une liste textuelle d'achats peut être ajoutée ; aucune sous-tâche indépendante n'est créée. |
| TASK-C05 | Réagir aux erreurs et aux validations répétées. | Le texte est conservé en cas d'échec ; un double envoi de la même action ne crée pas deux tâches. |
| TASK-C06 | Permettre de quitter ou annuler une création. | Aucune tâche vide ou brouillon fantôme n'est enregistré. |

L'intitulé peut être renseigné en langage naturel. Contrairement à la création d'une habitude ou d'un objectif, il n'est pas nécessaire d'interpréter automatiquement le texte, notamment les dates ambiguës. Le champ de date explicite fait autorité. Deux actions distinctes portant le même nom restent autorisées : on peut aller au supermarché plusieurs fois, sans créer une récurrence.

### 1.2. Informations fonctionnelles minimales

| Information | Règle |
|---|---|
| Identifiant | Stable et distinct d'une habitude, étape ou objectif. Généré automatiquement. |
| Intitulé | Obligatoire, non vide après suppression des espaces superflus. |
| Note | Facultative, texte simple modifiable ; aucune pièce jointe ni structure de sous-tâches imposée. |
| Date prévue courante | Date civile, Aujourd'hui par défaut lors de la création rapide ; peut être absente. |
| Date prévue initiale | Première valeur choisie à la création, éventuellement absente ; conservée lors des reprogrammations. |
| État | À faire ou Terminée. |
| Création et dernière modification | Dates/instants enregistrés automatiquement. |
| Réalisation effective | Date civile et instant de validation lorsque la tâche est terminée ; distincts de la date prévue. |
| Date prévue à la réalisation | Référence à la date prévue au moment de la dernière réalisation valide, éventuellement absente. |

Il s'agit d'informations nécessaires au comportement produit, non de colonnes imposées à la future base. Aucun niveau de priorité, catégorie, heure limite, durée estimée ou état intermédiaire n'est requis. La note est une donnée ordinaire du module public, pas du coffre privé ; les conditions de protection et d'export doivent être expliquées dans les réglages concernés. Une note facultative ne doit pas apparaître intégralement dans la liste compacte.

## 2. Planification et changement de journée

La date prévue indique quand l'utilisateur souhaite effectuer la tâche ; ce n'est pas une obligation récurrente, un rendez-vous horaire ou une sanction. Les dates civiles suivent les conventions locales du module Habitudes.

| Situation d'une tâche à faire | Groupe | Règle |
|---|---|---|
| Date prévue = aujourd'hui | Aujourd'hui | Visible dans la liste des tâches du jour. |
| Date prévue antérieure à aujourd'hui | À reprendre | Reste accessible dans Aujourd'hui, avec sa date prévue actuelle visible. |
| Date prévue future | À venir | Accessible depuis la vue secondaire ; n'entre pas dans la liste à faire du jour avant sa date. |
| Aucune date prévue | Sans date | Accessible depuis la vue secondaire ; ne devient pas automatiquement une tâche datée d'aujourd'hui. |
| Tâche terminée | Terminées / Historique | N'entre plus dans les tâches à faire ou à reprendre. |

- **TASK-P01 :** au changement de jour, recalculer les groupes de façon dérivée, sans écriture automatique de reprogrammation. Si une tâche du lundi n'est pas terminée, elle apparaît mardi dans À reprendre, toujours prévue le lundi.
- **TASK-P02 :** permettre de reprogrammer explicitement une tâche depuis À reprendre, Aujourd'hui, À venir ou Sans date. La date prévue courante est remplacée uniquement par l'action utilisateur ; la date initiale est préservée.
- **TASK-P03 :** permettre de retirer une date (Sans date), sans supprimer la tâche. Elle quitte alors la liste des tâches à faire datées et à reprendre.
- **TASK-P04 :** aucun report automatique, aucune répétition, suppression, clôture ou pénalité à minuit. Les tâches restent disponibles après une absence de plusieurs jours.
- **TASK-P05 :** une date future n'empêche pas de terminer la tâche plus tôt. Sa réalisation effective est enregistrée le jour réellement choisi par l'action ; la date prévue demeure consultable.
- **TASK-P06 :** lorsque l'application reste ouverte à minuit ou revient de veille, actualiser le jour affiché avant une nouvelle validation ; le traitement doit suivre la date civile de l'action, pas une date d'écran obsolète. Les dates déjà enregistrées ne se déplacent pas rétroactivement lors d'un changement de fuseau.

Une tâche sans date peut être effectuée directement depuis la vue secondaire. Il n'est pas nécessaire de la planifier avant de la terminer. Le report d'une tâche modifie son planning, jamais son historique de réalisation par lui-même.

## 3. Intégration dans Aujourd'hui et accès secondaire

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| TASK-U01 | Présenter Habitudes et Tâches comme deux sections visuellement distinctes. | Une case de tâche et une validation d'habitude ne sont pas confondues ; leurs compteurs sont séparés. |
| TASK-U02 | Ajouter un accès rapide aux tâches et permettre d'en créer une même sans habitude. | Une personne sans habitude active voit la section et peut ajouter sa première tâche. |
| TASK-U03 | Ne pas ajouter un onglet principal supplémentaire. | Une vue secondaire accessible depuis Tâches permet de retrouver À venir, Sans date et Historique. |
| TASK-U04 | Garder les tâches à reprendre atteignables et facilement identifiables. | La date précédente est lisible ; reprogrammer et terminer sont accessibles sans chercher dans l'historique. |
| TASK-U05 | Afficher les tâches terminées aujourd'hui séparément et sans encombrer la liste ouverte. | La réouverture reste accessible ; les tâches terminées les jours précédents restent dans l'historique. |
| TASK-U06 | Prévoir les états vide, chargement, enregistrement et erreur. | Ne pas annoncer « aucune tâche » lorsque la lecture n'est pas terminée ; l'échec d'écriture reste visible. |
| TASK-U07 | Adapter la liste au mobile et à l'ordinateur, et permettre les actions au clavier. | Texte lisible, actions utilisables au toucher et au clavier, état terminé identifiable sans dépendre uniquement de la couleur. |

**Proposition de présentation :** mettre en évidence les habitudes du jour, puis une section Tâches compacte disposant d'une saisie rapide, des tâches à faire datées d'aujourd'hui, des tâches à reprendre et des tâches terminées du jour. Une entrée discrète mène à la vue secondaire. La position exacte, la gestion du bouton global de création et la coexistence avec la navigation historique d'Aujourd'hui seront définies dans le module 04, sans ajouter de destination principale.

Quand un jour passé est consulté dans Aujourd'hui, ne pas confondre les tâches actuellement à reprendre avec les actions de ce jour passé. Proposition : afficher seulement les réalisations effectivement datées du jour sélectionné en historique de tâche ; maintenir l'ajout rapide explicitement associé à Aujourd'hui, ou le masquer dans le contexte passé. Ne pas créer ni antidater une tâche silencieusement. Le choix ergonomique final relève du module 04.

## 4. Cycle de vie et historique

| État | Entrée dans l'état | Actions |
|---|---|---|
| À faire | Création ou réouverture | Modifier, reprogrammer, terminer, supprimer. |
| Terminée | Validation explicite réussie | Consulter, rouvrir, supprimer. |

Les groupes « À reprendre », « À venir » et « Sans date » sont des vues dérivées de l'état et de la date prévue ; ils ne constituent pas des états persistants supplémentaires. Pas d'état En cours, Bloquée, Archivée ou Échouée.

- **TASK-V01 :** terminer en un geste. Enregistrer une seule réalisation effective ; une répétition de l'action déjà appliquée n'ajoute pas de deuxième réalisation. Un échec d'écriture ne doit pas confirmer la tâche à tort.
- **TASK-V02 :** permettre de rouvrir une tâche terminée, notamment pour corriger une coche accidentelle. Elle redevient À faire, quitte le compteur et l'historique des tâches effectivement terminées, garde sa date prévue et retrouve le groupe qui en découle. La prochaine validation enregistre une nouvelle date réelle de réalisation. L'historique simple reflète les réalisations valides courantes, pas chaque coche annulée.
- **TASK-V03 :** permettre de modifier son intitulé et sa note sans modifier automatiquement l'état, ni la date de création ou de réalisation. Une tâche encore ouverte peut être reprogrammée ; pour replanifier une tâche terminée pour une autre exécution, la rouvrir explicitement ou créer une nouvelle tâche.
- **TASK-V04 :** retirer définitivement une tâche de la base active avec une protection adaptée contre les suppressions involontaires (confirmation ou possibilité d'annulation fiable). Retirer également sa note et sa contribution au compteur/historique. N'effacer ni habitude, ni objectif, ni étape. Informer que les sauvegardes existantes peuvent encore contenir la tâche ; ne pas promettre l'effacement de copies externes.
- **TASK-V05 :** retrouver les tâches terminées dans un historique compact, classé par date effective de réalisation, plus récent d'abord ; ouvrir une tâche pour consulter sa note et ses dates. Conserver la date prévue initiale et celle en vigueur lors de sa réalisation, si disponibles.
- **TASK-V06 :** aucune suppression automatique liée à l'ancienneté ; garder les tâches non terminées et les tâches terminées tant que l'utilisateur ne les efface pas.

Exemple : tâche créée le 25 décembre, prévue le 25, reprogrammée manuellement le 27, terminée le 28. L'historique de réalisation indique le 28, avec la date initiale du 25 et celle prévue lors de la réalisation du 27 ; aucun échec n'est enregistré pour les jours intermédiaires. La conservation d'un journal exhaustif de toutes les modifications de date n'est pas exigée pour ce module simple.

## 5. Compteurs et séparation métier

**TASK-I01 :** afficher un compteur indépendant de tâches à faire pour Aujourd'hui et éventuellement le nombre de tâches terminées ce jour. Une tâche à faire admissible est datée d'aujourd'hui ou d'une date passée ; une tâche sans date ou future n'est pas incluse dans ce compteur. Une tâche terminée aujourd'hui compte une fois, quelle que soit sa date prévue. Les tâches terminées précédemment ne comptent pas pour aujourd'hui.

Proposition de libellé : « 3 à faire · 2 terminées aujourd'hui », avec distinction visuelle des tâches à reprendre. Un ratio, si retenu dans la maquette, est seulement un indicateur de file de tâches du jour ; il n'est pas un taux historique de réussite et ne doit pas utiliser un dénominateur incohérent lorsque des tâches sont ajoutées, reprogrammées ou supprimées. Préférer les deux nombres simples ; ne jamais afficher de 100 % artificiel en liste vide.

**TASK-I02 :** une tâche n'influence jamais les séries, les gels de séries, les taux de régularité, les badges d'habitudes, le suivi d'objectif ou un score synthétique de développement personnel.

**TASK-I03 :** aucune duplication automatique d'une étape d'objectif, aucune conversion automatique en habitude et aucune association contributive aux objectifs. Une éventuelle référence de soutien manuelle n'est pas nécessaire au périmètre validé. Refaire plusieurs fois une tâche identique ne crée pas de rythme.

**TASK-I04 :** ne pas développer de tableau de productivité, classement, statistiques de retard, taux de réussite ou récompenses propres aux tâches. Le module fournit des actions quotidiennes et un historique, non une évaluation de la personne.

## 6. Persistance, sauvegardes et fiabilité

Constat de l'audit : aucun objet métier Task n'apparaît dans les tables Dexie actuelles (`src/db/db.ts`) ni dans `BackupFile` (`src/lib/backup.ts`) ; `BACKUP_TABLES` et `readAll` (`src/hooks/backupTables.ts`) regroupent les données publiques pour les sauvegardes. Les occurrences de `todo` dans `src/lib/dayState.ts` concernent l'état journalier des habitudes. La navigation actuelle (`src/components/layout/tabs.ts`) n'a pas de destination Tâches. `useToday` gère déjà minuit et le retour de veille, à réutiliser si adapté. Ces constats ne signifient pas que des tâches sont déjà implémentées.

| ID | Garantie fonctionnelle |
|---|---|
| TASK-F01 | Créer, consulter, terminer, rouvrir, modifier et supprimer hors ligne ; réouverture de l'application sans perte de données validées. |
| TASK-F02 | Rendre les actions de création/validation robustes aux taps répétés, au rechargement et aux erreurs ; garantir une seule exécution logique d'une même opération, sans interdire deux tâches distinctes d'intitulé identique. |
| TASK-F03 | Inclure tâches ouvertes et terminées, notes, dates et identifiants dans les sauvegardes ordinaires, exports et copies automatiques qui représentent les données publiques complètes ; préserver la cohérence de restauration. |
| TASK-F04 | Restaurer les sauvegardes anciennes sans données de tâches : accepter le format ancien et signaler explicitement l'absence du module. Lors d'une restauration remplaçant les données locales, annoncer son effet sur les tâches existantes et sauvegarder/obtenir confirmation avant toute suppression ; pas d'effacement silencieux. |
| TASK-F05 | Appliquer la politique de restauration existante sans inventer de fusion automatique : au remplacement, restituer fidèlement le contenu sauvegardé ; si un mode fusion est ultérieurement conçu, empêcher les doublons et traiter les conflits explicitement. |
| TASK-F06 | Les données de tâches ne doivent pas altérer les tables ou résultats d'habitudes et d'objectifs ; une évolution du stockage doit préserver les données existantes. |
| TASK-F07 | Valider les données importées (identifiant, état, intitulé, dates et cohérence de réalisation). Ne pas annoncer une restauration complète si des tâches sont invalides ; expliquer l'échec ou l'éventuelle procédure explicite de réparation. Ne pas créer une réalisation fictive à partir d'un état incohérent. |
| TASK-F08 | Les sauvegardes et exports ne doivent pas récupérer les données du coffre privé par effet de bord ; le caractère public des tâches et de leurs notes doit rester clair. |

Ne pas imposer à ce stade un numéro de version Dexie, une architecture de stockage, une API ou une migration physique. Le développement devra prévoir un contrôle des sauvegardes anciennes, de la restauration avec tâches existantes, et des copies automatiques. Aucune migration ou exécution de code n'est réalisée dans cette phase de spécification.

## 7. Exclusions explicites — T11

Ne pas développer dans ce périmètre : sous-tâches hiérarchiques, listes de projets, Kanban, collaboration, affectations, dépendances, priorités multiples, catégories et étiquettes propres aux tâches, pièces jointes, estimations de durée, chronomètre de tâche, récurrence et gamification. Une liste de courses peut être une note textuelle ; une habitude récurrente relève du module Habitudes lorsque le besoin correspond réellement à un comportement répété. Les rappels de tâches sont reportés à une éventuelle évolution motivée par les usages, sans engagement de réalisation ni promesse de notification en arrière-plan.

## 8. Scénarios d'acceptation (à exécuter ultérieurement)

| ID | Scénario | Résultat attendu |
|---|---|---|
| AT-TASK-01 | Ajouter « Aller au supermarché » sans autre saisie depuis Aujourd'hui | Une tâche ouverte datée d'aujourd'hui, visible immédiatement après enregistrement. |
| AT-TASK-02 | Intitulé vide ou espaces seuls | Création refusée, aucun objet vide. |
| AT-TASK-03 | Ajouter note « Riz, lait, savon » | Note conservée, aucune sous-tâche créée. |
| AT-TASK-04 | Ajouter une tâche pour demain | Visible dans À venir, exclue des tâches à faire aujourd'hui. |
| AT-TASK-05 | Ajouter une tâche Sans date | Accessible dans Sans date ; pas de date inventée. |
| AT-TASK-06 | Arrivée de la date prévue d'une tâche future | Elle apparaît dans Aujourd'hui sans changement de date stockée. |
| AT-TASK-07 | Tâche non terminée hier, passage à aujourd'hui | Visible À reprendre avec date initiale inchangée, aucune pénalité. |
| AT-TASK-08 | Revenir après dix jours d'absence | Tâches non terminées toujours accessibles, aucune suppression ni report automatique. |
| AT-TASK-09 | Reprogrammer manuellement une tâche à reprendre vers demain | Quitte la file du jour ; garde sa date initiale ; nouvelle date courante explicite. |
| AT-TASK-10 | Retirer la date d'une tâche | Passe à Sans date, reste ouverte. |
| AT-TASK-11 | Terminer une tâche aujourd'hui | État Terminée, date réelle de réalisation enregistrée, tâche retirée de la file ouverte. |
| AT-TASK-12 | Terminer aujourd'hui une tâche prévue demain | Date réelle aujourd'hui, date prévue demain conservée. |
| AT-TASK-13 | Terminer une tâche sans date | Réalisation datée ; aucune date initiale fictive. |
| AT-TASK-14 | Rouvrir une tâche terminée par erreur | Revient dans son groupe d'après la date prévue ; le crédit de réalisation annulé disparaît. |
| AT-TASK-15 | Terminer à nouveau après réouverture un autre jour | Une réalisation valide datée du nouveau jour, pas de double comptage. |
| AT-TASK-16 | Modifier intitulé/note d'une tâche ouverte | État et date prévue inchangés. |
| AT-TASK-17 | Annuler une création | Aucun objet persistant créé. |
| AT-TASK-18 | Supprimer une tâche ouverte ou terminée, avec confirmation/protection | Disparaît de la base active et des compteurs ; autres modules intacts. |
| AT-TASK-19 | Deux créations distinctes « Aller au supermarché » | Deux tâches indépendantes, pas de récurrence automatique. |
| AT-TASK-20 | Double envoi de la même création ou validation répétée | Une seule opération logique créditée. |
| AT-TASK-21 | Échec d'écriture à la création/validation | Texte ou état récupérable, aucune confirmation trompeuse. |
| AT-TASK-22 | Aucune habitude active ; ouvrir Aujourd'hui | La section Tâches reste accessible. |
| AT-TASK-23 | Terminer une tâche un jour avec habitudes non faites | Seul le compteur de tâches change ; régularité, séries et gels inchangés. |
| AT-TASK-24 | Terminer une tâche au nom d'un jalon existant | Aucun changement du jalon ou de la progression d'objectif. |
| AT-TASK-25 | Tâche future, sans date, à reprendre et terminée hier | Répartition correcte ; seules les tâches ouvertes datées au plus tard aujourd'hui sont dans la file du jour. |
| AT-TASK-26 | Écran ouvert à minuit, puis validation après minuit | Nouvelle date locale utilisée ; aucune réalisation datée de la veille par erreur. |
| AT-TASK-27 | Retour de veille après changement de jour | Groupes recalculés, dates stockées préservées. |
| AT-TASK-28 | Fermer l'application hors ligne et la rouvrir | Tâches, notes, dates et états validés préservés. |
| AT-TASK-29 | Exporter puis restaurer des tâches ouvertes et terminées | Identifiants, état, note et dates correspondants ; cohérence du contenu restauré. |
| AT-TASK-30 | Restaurer un ancien fichier dépourvu de tâches sur une installation ayant des tâches | Absence signalée, effet du remplacement explicite, confirmation et sauvegarde avant effacement éventuel. |
| AT-TASK-31 | Restaurer deux fois le même fichier selon le mode remplacement | Même contenu, aucun doublement du nombre de tâches. |
| AT-TASK-32 | Import contenant une tâche terminée sans date de réalisation fiable ou avec date invalide | Signaler l'incohérence ; aucun succès ni date de réalisation inventés. |
| AT-TASK-33 | Consulter l'historique de tâches réalisées plusieurs jours différents | Classement par réalisation effective ; dates prévues consultables, aucune tâche ouverte présentée comme terminée. |
| AT-TASK-34 | Reprogrammation après création, puis réalisation | Date initiale, date prévue à la réalisation et date effective distinguées. |
| AT-TASK-35 | Ouvrir la liste vide | État vide utile ; pas de 100 % de réussite artificiel. |
| AT-TASK-36 | Sauvegarder des tâches alors que le coffre privé contient des données | Les tâches sont sauvegardées selon la politique publique ; aucune donnée du coffre privé ajoutée par effet de bord. |
| AT-TASK-37 | Consulter un jour passé dans Aujourd'hui | Aucun ajout ou achèvement silencieusement antidaté ; distinction entre historique et tâches ouvertes aujourd'hui. |
| AT-TASK-38 | Utiliser la création et la validation au clavier et sur petit écran | Actions accessibles, intitulé et état lisibles sans dépendre de la couleur. |

Ces 38 scénarios spécifient des comportements attendus ; ils ne constituent pas des tests exécutés.

## 9. Précisions à confirmer et dépendances

Les onze orientations sont approuvées. Pour garder le module simple, les précisions proposées dans cette version n'introduisent ni nouvelle méthode de suivi ni nouvelle catégorie de données métier indépendante. Avant la version 1.0, confirmer :

| Référence | Sujet | Proposition / dépendance |
|---|---|---|
| PT-01 | Affichage d'Aujourd'hui et historique | Section compacte, À reprendre visible, vue secondaire pour le reste ; lorsqu'un jour passé est affiché, aucune action ambiguë d'antidatage. Régler la position et le bouton de création au module 04. |
| PT-02 | Compteur et historique d'une tâche rouverte | Deux nombres simples (à faire, terminées aujourd'hui) ; une coche annulée ne représente plus une réalisation valide, sans journal exhaustif des clics. |
| PT-03 | Sauvegardes, confidentialité et suppression | Vérifier les comportements de restauration existants et les copies automatiques avant migration ; données de tâches publiques, sans extension implicite du coffre privé. |

La prochaine étape fonctionnelle est l'audit du module 04 — Aujourd'hui : cohérence de navigation entre Habitudes, Objectifs et Tâches, hiérarchie des informations et accès aux actions quotidiennes. Ne pas ajouter un tableau de bord surchargé ni modifier le code avant la revue coordonnée des modules.
