# Hability — Module 02 : Objectifs personnels

**Version :** 0.2 — arbitrages fonctionnels approuvés ; dépendances intermodules et vérifications restantes  
**Date :** 26 décembre 2026  
**Périmètre :** comportements et règles métier, sans choix de maquette ni de stockage.  
**Dépendance :** [Module 01 — Habitudes, v0.2](HABILITY-01-Specifications-fonctionnelles-Habitudes.md).

## 0. Vision et décisions

Un objectif exprime un résultat personnel ; une habitude, un comportement récurrent ; une étape, un jalon de l'objectif ; une tâche, une action ponctuelle. Hability ne doit pas devenir un outil de gestion de projets complexe. Un objectif peut exister seul, avec ou sans échéance, étapes et habitudes liées.

| ID | Orientation retenue |
|---|---|
| O01 | Création rapide par une phrase, interprétation révisable. |
| O02 | Distinguer résultat, efforts et étapes ; un seul indicateur principal. |
| O03 | Quatre méthodes de suivi, dont la mesure de valeur à trois variantes. |
| O04 | Échéance, priorité et description facultatives. |
| O05 | Plusieurs habitudes par objectif, et plusieurs objectifs par habitude. |
| O06 | Lien de soutien distinct d'un lien contributif explicite. |
| O07 | Créditer les efforts partiels et bonus compatibles. |
| O08 | Étapes facultatives pour toutes les méthodes. |
| O09 | Cycle de vie simple, clôture et réouverture explicites. |
| O10 | Transformer progressivement les nouveaux défis en modèles d'objectifs ; préserver les anciens. |
| O11 | Historique, relevés et bilans ; prévisions secondaires, reportées de préférence. |
| O12 | Fiabilité des contributions, corrections et données historiques. |

| Arbitrage | Règle retenue |
|---|---|
| P-OBJ-01 | Étapes internes, sans duplication ni synchronisation automatique avec la to-do list. |
| P-OBJ-02 | Journal cumulatif traçable, distinct des relevés de valeur observée. |
| P-OBJ-03 | Quantités/durées réellement enregistrées et journées complètes selon la méthode choisie. |
| P-OBJ-04 | Liens datés, règles historiques versionnées, provenance et corrections ; architecture non imposée. |
| P-OBJ-05 | Régularité pondérée par les attentes évaluables dans une fenêtre fixe, règles Habitudes réutilisées. |
| P-OBJ-06 | Clôture conservée, résultat vérifiable séparément ; suppression des contributions effacées. |
| P-OBJ-07 | Aucune contribution ni référence d'une habitude privée vers un objectif public, même déverrouillé. |
| P-OBJ-08 | Cibles croissantes et décroissantes, dépassements visibles, pas de pourcentage de progression sans référence initiale fiable. |

Les huit arbitrages P-OBJ-01 à P-OBJ-08 et les cinq arbitrages complémentaires A-OBJ-01 à A-OBJ-05 ont été approuvés. Les règles correspondantes sont consolidées dans cette version ; la section 9 récapitule les décisions et leurs dépendances résiduelles. Aucun développement de fonctionnalité n'est autorisé implicitement par cette spécification.

## 1. Création et configuration

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| OBJ-C01 | Créer rapidement à partir d'un intitulé seul. | « Obtenir ma certification AWS » suffit ; le suivi manuel est proposé par défaut. |
| OBJ-C02 | Interpréter une phrase quand ses éléments sont clairement reconnus. | « Lire 1 000 pages avant le 30 juin 2027 » propose une cible, une unité, un suivi cumulatif et une échéance ; l'utilisateur les confirme/corrige. |
| OBJ-C03 | Ne pas imposer une interprétation incertaine. | Une phrase ambiguë conserve son texte ; une mesure, une date ou un point de départ ne sont jamais inventés. |
| OBJ-C04 | Proposer les réglages essentiels sans afficher toutes les options. | Titre et méthode visibles ; description, catégorie, priorité, échéance, étapes et liens accessibles au besoin. |
| OBJ-C05 | Autoriser un objectif sans habitude liée. | Enregistrement, suivi manuel, historique et clôture restent possibles. |
| OBJ-C06 | Proposer des modèles facultatifs. | Un modèle préremplit des valeurs modifiables, ne crée pas silencieusement une habitude ni une tâche. |
| OBJ-C07 | Modifier l'objectif sans réinterpréter les anciens résultats. | Renommer ne change ni le type ni l'unité ; changement de cible ou de période explicite et traçable. |

| Paramètre | Valeur initiale proposée | Règle |
|---|---|---|
| Intitulé | Vide | Obligatoire ; non vide après nettoyage. |
| Méthode principale | Confirmation manuelle | Modifiable tant qu'aucun historique de suivi ne serait réinterprété ; ensuite, appliquer A-OBJ-02. |
| Début | Aujourd'hui | Personnalisable ; une date future produit l'état Programmé. |
| Échéance | Aucune | Facultative ; date civile incluse, non antérieure au début. |
| Description, catégorie, priorité | Aucune | Facultatives ; ne conditionnent pas les calculs. |
| Étapes | Aucune | Facultatives, propres à l'objectif. |
| Habitudes liées | Aucune | Facultatives sauf pour la méthode de régularité, qui nécessite une source évaluable. |

Une création future n'entraîne aucun rétrocrédit. Une date de début passée n'importe pas automatiquement des efforts antérieurs à la création d'un lien. Le formulaire n'exige pas une échéance arbitraire.

## 2. Méthodes de suivi

| Méthode principale | Variantes | Exemple | Condition de réussite vérifiable |
|---|---|---|---|
| Atteindre une valeur | Valeur observée | Obtenir 850 points au TOEIC | Dernier relevé recevable atteint la cible dans le sens attendu. |
| Atteindre une valeur | Quantité ou durée cumulée | Lire 1 000 pages | Total calculé atteint la cible. |
| Atteindre une valeur | Journées complètes cumulées | Effectuer 30 jours de pratique | Nombre de dates qualifiées atteint la cible. |
| Accomplir des étapes | — | Constituer un dossier de candidature | Toutes les étapes requises sont terminées, au moins une existe. |
| Maintenir une régularité | — | Tenir au moins 80 % sur trois mois | Fenêtre terminée, données évaluables et seuil atteint. |
| Confirmer un résultat | — | Décrocher un emploi | Confirmation explicite de l'utilisateur. |

Les trois variantes de valeur ne constituent pas trois objectifs simultanés. Une méthode est principale ; les étapes et habitudes sont complémentaires et ne fusionnent pas leurs pourcentages dans un score artificiel.

**A-OBJ-02 — validé :** conserver les règles historiques lors des modifications.

- Modifier l'intitulé, la description, la priorité ou la catégorie n'altère pas les résultats.
- Modifier une cible ou une échéance reste possible ; présenter l'effet sur le résultat actuel et enregistrer l'ancienne et la nouvelle configuration, ainsi que leur date d'effet. Une modification ordinaire ne réécrit pas une clôture antérieure ni sa fenêtre d'évaluation. Après clôture, une nouvelle cible de suivi nécessite une réouverture ou un nouvel objectif.
- Tant qu'aucun historique dépendant de la méthode, de la grandeur ou de l'unité ne serait réinterprété, permettre de les corriger. Après suivi, ne pas changer directement de méthode ni d'unité incompatible ; proposer un nouvel objectif avec son propre suivi et préserver l'ancien. Une conversion d'unité compatible, déterministe et traçable peut être proposée sans altérer les valeurs sources (par exemple minutes/heures).
- Un changement de sens de cible qui modifie la signification du résultat doit être traité comme une révision explicite, sans réécrire les verdicts historiques. Une correction de donnée passée demeure possible selon les règles de la méthode concernée.

### 2.1. Valeur observée

- **OBJ-M01 :** enregistrer une valeur réellement constatée, la date du relevé et éventuellement une note. Plusieurs relevés le même jour sont possibles ; le plus récent selon un ordre stable est affiché. Corriger un relevé passé ne remplace pas automatiquement un relevé ultérieur.
- **OBJ-M02 :** définir une cible et son sens (atteindre au moins / atteindre au plus). Le sens est explicite si la valeur initiale manque ; il n'est pas déduit arbitrairement du nom.
- **OBJ-M03 :** afficher la valeur actuelle et l'écart à la cible. Si la valeur initiale fiable I et la cible T diffèrent, progression brute = (V − I) / (T − I) × 100. Exemple : 500 → 850, V=700 : 57,14 %. Exemple décroissant : temps sur un parcours de 40 à 30 minutes, V=35 : 50 %.
- **OBJ-M04 :** si la référence initiale manque, afficher « progression depuis le départ indisponible », sans calculer un faux pourcentage. Si aucun relevé n'existe, afficher « Aucun relevé ». Si la cible est égale au point de départ, la condition de cible peut être satisfaite mais le pourcentage de chemin n'est pas défini.
- **OBJ-M05 :** les régressions réelles et dépassements sont visibles ; la barre peut être bornée à 0–100 % mais le résultat brut et l'écart restent disponibles. Les habitudes liées à une valeur observée soutiennent l'objectif sans modifier une mesure indépendante.

### 2.2. Quantité ou durée cumulée — P-OBJ-02

Le cumul décrit un effort additionnable, pas une mesure indépendante. Le point de départ peut être zéro s'il est choisi ou correspond à un nouveau projet. Ne pas imposer zéro aux objectifs déjà entamés.

**Total = valeur initiale + contributions admissibles + ajouts manuels + ajustements explicites.**

| Action utilisateur | Effet métier |
|---|---|
| Ajouter une quantité | Ajout incrémental daté, exprimé dans l'unité compatible. |
| Renseigner le total actuel | Calculer et enregistrer un ajustement delta après affichage de l'ancien total, du nouveau total et de la différence. |
| Corriger une erreur | Modifier ou annuler une entrée identifiée ; répercuter la correction sans créer un ajout involontaire. |
| Ajouter une pratique manuelle | Préciser qu'il s'agit d'une pratique non déjà comptabilisée ; afficher les contributions récentes pour limiter les doublons. |

Exemple : départ 300 pages ; lundi +20 ; mardi +15 ; ajout manuel +40 : total 375. Renseigner 400 enregistre +25. Si mardi est corrigé de 15 à 10, le total devient 395, puisque l'ajustement de +25 reste un delta. Le chiffre 400 n'est pas un verrou. Pour une mesure absolue indépendante, utiliser le suivi Valeur observée.

Les ajustements négatifs nécessaires à une correction restent possibles ; refuser les nombres non finis, les unités incompatibles et les résultats impossibles dans le domaine choisi. Les ajouts ordinaires sont positifs. L'unité et la précision d'affichage restent cohérentes ; les arrondis d'affichage ne modifient pas les valeurs enregistrées.

### 2.3. Journées complètes cumulées — A-OBJ-01

Un jour qualifié est une date civile admissible avec au moins une réalisation complète au sens de la configuration historique de l'habitude contributive, ou une déclaration manuelle admissible. **Une date civile ne compte qu'une seule fois par objectif**, quel que soit le nombre d'habitudes contributives, de sessions ou de saisies admissibles ce jour. Les liens, dates de suivi et fenêtres de contribution restent applicables.

Exemple : pratiquer l'anglais 100 jours. Réviser le vocabulaire, écouter un podcast et pratiquer la conversation le même jour, avec trois habitudes entièrement réalisées, crédite une seule journée. Pour compter les exercices ou les heures, choisir un cumul quantitatif ou de durée explicite, pas un compteur de jours.

Une réalisation complète hors rythme peut compter ; un gel de série ou un effort partiel ne peut pas compter. Un ajout manuel de journée complète doit identifier sa date ; informer si la date est déjà créditée, sans augmenter le compteur. Conserver la provenance des réalisations admissibles : lorsqu'une réalisation est corrigée, retirée ou supprimée, la journée reste créditée si une autre source admissible subsiste ; sinon elle est retirée. Chaque objectif possède son propre ensemble de dates. Cette déduplication par date n'est pas une règle de la régularité : deux attentes distinctes de deux habitudes restent deux attentes dans le calcul pondéré de la section 2.5.

### 2.4. Étapes — P-OBJ-01

- **OBJ-E01 :** créer, renommer, réordonner, dater (facultatif), compléter et corriger des jalons significatifs.
- **OBJ-E02 :** afficher le nombre d'étapes terminées sur le nombre d'étapes requises ; zéro étape = aucun suivi par étapes disponible, jamais 100 %.
- **OBJ-E03 :** autoriser des étapes pour tous les types, sans faire évoluer le résultat principal des autres méthodes.
- **OBJ-E04 :** modifier ou retirer une étape en signalant l'effet sur le résultat ; préserver l'historique de clôture et appliquer la règle de vérifiabilité.
- **OBJ-E05 :** ne créer ni synchroniser automatiquement une tâche Aujourd'hui ou une habitude. Exemple : « Terminer ma formation AWS » (étape), « télécharger un support aujourd'hui » (tâche), « réviser 30 minutes chaque jour » (habitude).

### 2.5. Régularité et couverture — P-OBJ-05 / A-OBJ-03

Un objectif précise un seuil de régularité (0 < seuil ≤ 100 %) et une fenêtre de suivi. Une date de fin est nécessaire pour constater la réussite définitive d'un objectif de maintien ; sans fin, présenter un suivi continu, sans déclaration automatique de réussite définitive. Le seuil n'est pas un objectif de journées complètes.

Pour chaque habitude contributive, appliquer les règles du module Habitudes, y compris les exclusions, quotas ajustés, bonus et périodes closes. Utiliser les règles valides aux dates considérées et l'intersection avec la fenêtre d'objectif, les dates de lien et les phases actives, sous réserve des règles de périodes civiles ci-dessous. Ne jamais développer un second moteur de régularité contradictoire.

**R = 100 × somme des réalisations complètes créditées / somme des attentes évaluables.**

Exemple : réviser 6/7 et faire du sport 1/3 sur la même fenêtre donne 7/10 = 70 %, non 59,5 %. Le rythme quotidien pèse naturellement plus, car chaque attente compte une fois. Les réalisations bonus ne peuvent augmenter R au-delà de 100 %. Les objectifs de régularité n'ajoutent ni temps, ni quantités partielles, ni gels aux réussites.

- Les jours non prévus, passés volontairement et en pause sont exclus conformément au module Habitudes ; absence de saisie sur une attente échue n'est pas une exclusion.
- Fréquences fixes : seules les occurrences échues évaluables sont définitives ; aujourd'hui encore ouvert n'est pas un échec définitif.
- Quotas : n'intégrer aux résultats définitifs que les périodes civiles clôturées et entièrement contenues dans la fenêtre d'objectif et dans les intervalles contributifs de l'objectif (lien valable et phases de suivi ouvertes). Une semaine ou un mois civil tronqué par le début/la fin de l'objectif, du lien ou par une fermeture de suivi est exclu, même après sa clôture civile ; proposer des dates alignées si cela aide l'utilisateur. Ne pas créer un prorata supplémentaire pour ces fragments. À l'intérieur d'une période civile entière admissible, les interruptions de l'habitude (pause, exceptions, date d'activité, archivage) restent évaluées par le quota ajusté de HABILITY-01, sans double ajustement.
- Quota ajusté nul et période non évaluable : exclus du numérateur et du dénominateur. Si aucun dénominateur, afficher « Pas encore de données évaluables », jamais 0 % ni 100 %.
- Période ouverte : afficher de façon distincte l'avancement provisoire, sans le mélanger à la régularité définitive. Les futures occurrences ne sont ni des échecs ni des données manquantes.
- Une pause ne prolonge jamais automatiquement l'échéance. Une réussite définitive ne peut être constatée avant la fin de la fenêtre, même si le seuil est atteint plus tôt.

**Couverture et interprétation du résultat.** La régularité évalue le respect des engagements évaluables ; la couverture indique la part du suivi ayant effectivement pu être évaluée. Ces indicateurs ne sont pas interchangeables.

| Fréquence | Couverture à présenter |
|---|---|
| Quotidienne, jours spécifiques, intervalle fixe | Occurrences échues évaluables / occurrences échues initialement prévues dans le périmètre contributif, avant exclusion des pauses et jours volontairement passés ; les échecs évaluables comptent dans la couverture. |
| Quota hebdomadaire ou mensuel | Nombre de périodes civiles entièrement retenues, partiellement exclues, ouvertes et non évaluables ; pour chaque période retenue, indiquer jours admissibles / jours civils et quota ajusté, conformément à Habitudes. |
| Plusieurs fréquences ou historiques incomplets | Afficher la couverture par habitude/fréquence et signaler les informations non reconstructibles. Ne pas fabriquer un pourcentage de couverture global à partir de jours, occurrences et périodes hétérogènes. |

Exemples :

- 24 réussites sur 30 attentes évaluables : régularité 80 %, couverture 30/30. 4 réussites sur 5 attentes évaluables pour 30 attentes initialement prévues : régularité 80 %, couverture 5/30 (16,7 %). Les résultats ne doivent pas sembler également représentatifs.
- Objectif du 15 janvier au 15 avril, quota mensuel contributif sur toute la fenêtre : janvier et avril exclus car partiels ; février et mars seuls évaluables définitivement une fois clôturés, sous réserve des règles Habitudes. Si l'habitude est en pause certains jours de février, appliquer son quota ajusté existant.

Ne pas imposer de seuil minimal universel de couverture arbitraire. Quand la couverture est partielle, présenter les exclusions et avertir que le résultat ne représente que le suivi évaluable ; cela n'invalide pas automatiquement un seuil atteint sur des attentes réellement évaluables. À la clôture, si le seuil est atteint sur un suivi incomplet mais fiable, rendre cette réserve visible avant la confirmation et conserver la couverture associée au résultat. Si aucune attente n'est évaluable, aucune réussite de régularité ne peut être déclarée. Si des données historiques inconnues empêchent de vérifier le résultat, le signaler comme non vérifiable plutôt que de présenter une réussite certaine ; ne pas confondre cette situation avec les pauses ou exceptions légitimes. L'opportunité d'un minimum de couverture pourra être réexaminée après tests d'usage, sans bloquer la règle validée.

## 3. Habitudes associées et contributions — P-OBJ-03/04/07

| Type de lien | Effet sur le résultat principal |
|---|---|
| Soutien | Relation informative ; les efforts restent consultables, pas de crédit automatique. |
| Contribution quantitative | Quantité réellement enregistrée compatible, y compris partiels et bonus. |
| Contribution durée | Durée réelle enregistrée dans une unité compatible, sans doublon de chrono. |
| Contribution jours complets | Seulement les journées satisfaisant la règle historique de réussite. |
| Contribution régularité | Attentes et réussites évaluables, calculées comme au module Habitudes. |

| ID | Exigence |
|---|---|
| OBJ-L01 | Ajouter/retirer un lien depuis l'objectif ou l'habitude ; afficher son rôle sans ambiguïté. Le lien de soutien est le choix prudent par défaut. |
| OBJ-L02 | Plusieurs liens sont possibles, mais une réalisation ne doit contribuer qu'une fois au même objectif. Deux objectifs différents peuvent utiliser la même réalisation. |
| OBJ-L03 | Enregistrer date d'effet, éventuelle date de fin, rôle, méthode, unité et règle de conversion valides pour chaque intervalle. Les périodes d'un même lien ne se chevauchent pas pour un crédit identique. |
| OBJ-L04 | Par défaut, contribution à partir de la date d'effet, sans reprise automatique du passé. Toute inclusion antérieure est une action explicite avec aperçu et contrôle des doublons. |
| OBJ-L05 | Une journée libre ou de pause peut recevoir une réalisation volontaire : quantité/durée réellement enregistrée ou journée complète, selon méthode ; aucun changement indu de régularité. |
| OBJ-L06 | Un changement incompatible de mode ou d'unité arrête les futurs crédits incompatibles et avertit ; proposer de garder le soutien ou terminer le lien contributif. Ne pas réinterpréter les anciennes contributions. |
| OBJ-L07 | Une correction explicite d'une source conserve sa date métier et ses règles historiques ; les résultats dépendants sont recalculés. Une correction après clôture affecte la preuve, jamais la décision de clôture par elle-même. |
| OBJ-L08 | L'archivage ou la fin d'une habitude conserve les contributions historiques ; retirer un lien ne les efface pas. |
| OBJ-L09 | Toute contribution est identifiable par sa provenance (source, date, quantité/type et règle applicable). La représentation technique — calcul dérivé ou matérialisation — sera décidée lors de la conception. |
| OBJ-L10 | Une habitude privée ne peut être associée à un objectif public, même déverrouillée, ni être exposée via les statistiques, historique, export public ou notification. |

Les unités sont compatibles lorsqu'elles représentent la même grandeur et ont une conversion explicite, déterministe et exacte dans la précision retenue (minutes/heures par exemple). Ne pas assimiler pages et livres, étapes et journées, quantité et durée par simple ressemblance. Les contributions sont des efforts réellement saisis, non la cible théorique de l'habitude.

**A-OBJ-04 — validé :** lors d'un passage public → privé, prévenir l'utilisateur de l'effet possible sur les objectifs associés et demander confirmation. Avant que le changement ne soit confirmé, couper les liens publics actifs et retirer des vues, calculs, historiques, notifications et exports publics toute référence ou contribution susceptible de révéler l'habitude devenue privée ; isoler les traces si leur conservation est légitime et sûre. Les agrégats, anciennes clôtures et badges ne doivent pas permettre de contourner cette protection. Préserver les objectifs eux-mêmes et leurs résultats indépendants ; lorsqu'une réussite dépend de preuves désormais indisponibles côté public, appliquer P-OBJ-06 sans révéler l'identité ni les données de la source. En cas d'échec du traitement, ne pas confirmer un passage au privé incomplet. La stratégie de stockage/isolation, les copies et sauvegardes déjà produites et les règles de divulgation précises restent à concevoir lors de l'audit Confidentialité ; ne pas promettre l'effacement de copies externes. Ne pas inventer un module d'objectifs privés pour contourner le problème.

## 4. Cycle de vie et clôture — P-OBJ-06

| État utilisateur | Conditions | Actions |
|---|---|---|
| Programmé | Non clôturé, début futur ; état dérivé | Modifier, supprimer, avancer la date de début. |
| En cours | Non clôturé, début atteint | Suivre, modifier, réaliser un bilan, clôturer ou arrêter. |
| Clôturé | Décision explicite de terminer, résultat documenté | Consulter, réexaminer, rouvrir, supprimer. |
| Arrêté | Décision explicite d'abandonner/interrompre définitivement le projet à ce stade | Consulter, rouvrir, supprimer. |

L'échéance dépassée est un signal, pas un état imposé ni un échec automatique. L'atteinte calculée d'une cible propose de clôturer ; ne clôture pas silencieusement. La méthode manuelle demande une confirmation de résultat. Un objectif peut être arrêté sans perdre l'historique ; aucune réussite numérique n'est inventée.

- **OBJ-V01 :** enregistrer date, décision, configuration de résultat et éléments nécessaires pour expliquer une clôture. Ne pas présenter une réussite comme atteinte si elle ne satisfait pas la méthode choisie ; une réussite déclarative est identifiée comme telle.
- **OBJ-V02 :** figer la fenêtre de contribution à la clôture, sans rendre les corrections de dates antérieures impossibles. Les nouveaux efforts après la clôture ne s'ajoutent pas au résultat clos ; idem pour un arrêt.
- **OBJ-V03 :** après correction ou suppression d'une source, recalculer la preuve avec les données restantes. L'état Clôturé reste ; si le résultat ne prouve plus la réussite précédemment constatée, afficher « Réussite historique non vérifiable », avec résultat actuel si disponible. Ne pas retenir une copie des données effacées pour afficher un succès artificiel.
- **OBJ-V04 :** une mesure indépendante ou une confirmation manuelle non dépendante de la source supprimée reste valable. Une absence de données peut rendre un résultat indisponible, pas nécessairement égal à zéro.
- **OBJ-V05 :** proposer une réouverture explicite en conservant la trace de l'ancienne clôture. Les nouveaux crédits reprennent à la date choisie au plus tôt à la réouverture par défaut ; pas de récupération silencieuse des efforts pendant la période fermée. Une reprise historique exige une action explicite et un aperçu.
- **OBJ-V06 :** supprimer définitivement un objectif après confirmation. Effacer ses données propres, liens, étapes, mesures, bilans, contributions dérivées dédiées ; ne supprimer ni habitudes ni leurs journaux, ni tâches indépendantes. Les badges globaux relèvent de la politique du module Motivation.
- **OBJ-V07 :** lors de la suppression définitive d'une habitude, confirmer en montrant ses effets sur les objectifs liés (dans le respect de la confidentialité), supprimer ses références et crédits dépendants de la base active, recalculer les résultats et préserver les objectifs. L'archivage est proposé comme alternative non destructive.

Exemple : objectif de 1 000 pages clôturé avec 1 000, dont 300 issues d'une habitude supprimée. Après suppression : 700/1 000 et « Réussite historique non vérifiable », objectif toujours clôturé. À l'inverse, supprimer une habitude de préparation au TOEIC ne retire pas un relevé indépendant de 850 points.

## 5. Consultation, progression et bilans

| ID | Exigence |
|---|---|
| OBJ-U01 | Consulter une liste d'objectifs en cours et programmés ; retrouver clôturés et arrêtés dans une vue secondaire. |
| OBJ-U02 | Dans le détail, afficher d'abord le résultat principal dans son unité, la cible et éventuellement la date ; effort/étapes en sections secondaires. |
| OBJ-U03 | Proposer une action de suivi adaptée à la méthode : relever une valeur, ajouter un effort, gérer des étapes, consulter la régularité ou confirmer le résultat. |
| OBJ-U04 | Consulter un historique chronologique explicable, avec source et corrections pertinentes, sans exposer des détails techniques de stockage. |
| OBJ-U05 | Réaliser un bilan facultatif : note, réexamen de l'échéance, ajustement du plan. Un bilan n'est pas un nouveau relevé ni une réussite. |
| OBJ-U06 | Présenter l'absence et l'incertitude des données distinctement de zéro et d'un échec. Aucun indicateur décoratif ne doit simuler un progrès. |
| OBJ-U07 | Dans Aujourd'hui, privilégier les actions du jour (habitudes et tâches) ; montrer une synthèse d'objectifs seulement si elle aide à décider ou agir, sans ajouter une deuxième case de validation pour une même réalisation. |

Les prévisions automatiques de date de réussite ne sont pas nécessaires au suivi de base. Les conserver uniquement comme éléments secondaires si leur fiabilité est démontrée ; ni trois relevés, ni quatorze jours, ni sept jours ne suffisent automatiquement à garantir une extrapolation crédible. Recommander leur retrait de l'expérience principale pendant la refonte.

## 6. Défis et migration — O10/O12 / A-OBJ-05

Les défis existants correspondent notamment à un nombre de journées complètes d'une habitude sur un mois civil. Ils ne doivent pas être assimilés à des quotas de régularité si leurs règles historiques diffèrent. Un nouveau défi pourra être un modèle d'objectif à journées complètes, avec dates et lien prédéfinis. Ne pas créer un défi et un objectif concurrent pour la même action.

**A-OBJ-05 — validé :** intégrer progressivement les nouveaux défis aux modèles d'objectifs. Avant toute migration des anciens défis, établir une correspondance vérifiée sur les données existantes : période, règle de réussite, source, état et résultat historique, ainsi que badges associés. Ne convertir un défi que lorsque les règles sont compatibles et que l'effet est contrôlable, sans duplication des crédits ou des récompenses. Conserver les originaux jusqu'à validation de la migration ; les défis non convertibles restent consultables dans leur format historique. L'intégration de nouveaux défis ne dépend pas d'une conversion forcée des anciens. La politique détaillée des badges globaux reste à coordonner avec Motivation.

- Conserver les défis anciens, leurs périodes, résultats vérifiables et badges légitimement acquis ; ne pas prétendre reconstruire les résultats historiques non disponibles.
- Un défi expiré n'est pas prolongé automatiquement. Sa période et son résultat restent consultables ; migration d'un défi actif sans clôture inventée.
- Pour chaque objectif hérité, déterminer si les mesures quantitatives expriment une valeur observée ou un cumul. Si le modèle ancien est ambigu (relevés servant de recalage et liaison automatique), conserver l'original, identifier l'ambiguïté et prévoir une confirmation ou migration spécifique ; ne pas transformer automatiquement un ancien recalage absolu en ajout.
- Ne pas inventer date de début de lien, unité, mode, cible historique ou donnée manquante. Signaler ce qui n'est pas reconstructible, conformément à P-07 Habitudes.
- Assurer sauvegarde vérifiée avant migration destructive, contrôle des comptes d'objets, rapprochement des résultats avant/après, possibilité de reprise, et cohérence des exports/imports et références.

## 7. Garanties de fiabilité

| ID | Garantie |
|---|---|
| OBJ-F01 | Même configuration historique, mêmes données admissibles, même résultat dans toutes les vues. |
| OBJ-F02 | Un nouvel enregistrement, une correction, un arrêt de chrono répété, un rechargement ou une importation réitérée ne créditent pas deux fois la même source. |
| OBJ-F03 | Une session traversant minuit contribue selon les segments datés produits par Habitudes, hors pauses ; les liens et fenêtres applicables à chaque date sont respectés. |
| OBJ-F04 | Écritures liées cohérentes : en cas d'échec, aucune source sans effet correspondant ni crédit orphelin persistant ; recalcul ou réparation contrôlée. |
| OBJ-F05 | Dates civiles cohérentes avec Habitudes ; ne pas déplacer les anciens efforts si le fuseau change. |
| OBJ-F06 | Après restauration/import, résultats, règles, dates, identifiants, états et références cohérents ; provenance contrôlable. |
| OBJ-F07 | Ne pas exposer les données privées dans les calculs publics, le contenu lisible, les notifications, les agrégats ou les exports publics. |
| OBJ-F08 | Fonctionnement hors ligne, avec la persistance locale actuelle ; aucun service distant requis pour les calculs de base. |

Constats de l'audit du code existant à traiter : modèle `GoalTracking` à trois types exclusifs, date cible obligatoire, une seule habitude par suivi quantitatif ou qualitatif, étapes réservées au type `MILESTONES` (`src/db/types.ts`). Les recalculs existants de `goalReadings` et `qualitativeProgress` sont à comparer aux nouvelles exigences : historique de liens, compatibilité de modes, absence ou archivage de la source, ajustements et clôture. Un recalage ancien est un comportement documenté, pas automatiquement un bug. Ces constats ne signifient pas que les nouvelles règles sont déjà implémentées.

## 8. Scénarios d'acceptation (à exécuter ultérieurement)

| ID | Scénario | Résultat attendu |
|---|---|---|
| AT-OBJ-01 | Créer « Obtenir AWS », aucun autre réglage | Objectif sauvegardé, suivi manuel, sans échéance imposée. |
| AT-OBJ-02 | « Lire 1 000 pages avant le 30 juin 2027 » | Proposition révisable ; pas de duplication de tâche. |
| AT-OBJ-03 | Phrase ambiguë, aucune valeur détectable | Texte conservé, aucune donnée inventée. |
| AT-OBJ-04 | Début futur | Programmé, puis En cours à la date prévue. |
| AT-OBJ-05 | Valeur observée 500 → 850, actuel 700 | 57,14 % brut, 150 points restants. |
| AT-OBJ-06 | Cible décroissante 40 → 30, actuel 35 | 50 %, 5 unités restantes. |
| AT-OBJ-07 | Valeur initiale inconnue, actuel 700, cible 850 | Valeur et écart ; aucun pourcentage de chemin. |
| AT-OBJ-08 | Départ égal à cible, ou aucun relevé | Pas de division par zéro ; absence distincte d'un résultat connu. |
| AT-OBJ-09 | Départ 300, +20, +15, +40, ajustement à 400 | Delta +25 ; total 400. |
| AT-OBJ-10 | Corriger ensuite +15 en +10 | Total 395 ; delta antérieur inchangé. |
| AT-OBJ-11 | Habitude quantité 15/20, puis 25/20 | +15 puis +25 si lien compatible ; régularité indépendante. |
| AT-OBJ-12 | Habitude durée 20/30 ; réalisation libre ou en pause | +20 min admissibles ; pas de modification de régularité liée à ce jour libre/pause. |
| AT-OBJ-13 | Routine 2/3, puis 3/3 | 0 puis 1 journée complète pour le jour. |
| AT-OBJ-14 | Deux sessions complètes même jour, même habitude | Une journée complète au maximum. |
| AT-OBJ-15 | Lien ajouté le 10 ; effort le 9 | Aucun crédit antérieur sans reprise explicite. |
| AT-OBJ-16 | Lien terminé le 20 ; effort le 21 | Anciens crédits conservés, pas de nouveau crédit. |
| AT-OBJ-17 | Changement pages → minutes sur une habitude | Anciennes pages préservées, futures minutes non créditées comme pages. |
| AT-OBJ-18 | Soutien seul d'une mesure TOEIC | Habitude n'ajoute aucun point ; mesure modifiable indépendamment. |
| AT-OBJ-19 | Régularité 6/7 et 1/3 | 70 % pondéré, couverture explicable. |
| AT-OBJ-20 | Quota initial 3, deux jours de pause, 2 réussites sur semaine entière clôturée | 2/2 selon HABILITY-01, pas un second calcul divergent. |
| AT-OBJ-21 | Quota ajusté nul ou aucune attente évaluable | Exclusion ; aucune réussite artificielle. |
| AT-OBJ-22 | Quota ouvert, cible provisoirement atteinte | Suivi provisoire, pas de clôture ni de réussite définitive. |
| AT-OBJ-23 | Régularité sans échéance, seuil atteint | Suivi continu ; pas d'état Atteint définitif calculé. |
| AT-OBJ-24 | Étapes facultatives sous objectif cumulatif | Étapes n'altèrent pas le cumul. |
| AT-OBJ-25 | Méthode étapes sans étape | Ni 100 % ni réussite automatique. |
| AT-OBJ-26 | Cocher étape interne | Aucune tâche ponctuelle créée/cochée automatiquement. |
| AT-OBJ-27 | Échéance dépassée, cible non atteinte | Signal de retard, statut inchangé. |
| AT-OBJ-28 | Cible atteinte avant échéance (valeur cumulative) | Proposition de clôture, aucune clôture silencieuse. |
| AT-OBJ-29 | Objectif clôturé, effort nouveau le lendemain | Résultat clos inchangé par cet effort. |
| AT-OBJ-30 | Réouverture après plusieurs jours | Crédit futur ; intervalle fermé exclu par défaut. |
| AT-OBJ-31 | Habitude archivée ayant apporté 300 pages | Contribution historique conservée. |
| AT-OBJ-32 | Supprimer cette habitude d'un objectif clos à 1 000/1 000 | 700/1 000, clôture conservée, réussite historique non vérifiable. |
| AT-OBJ-33 | Supprimer une habitude de soutien à un relevé indépendant | Relevé indépendant maintenu. |
| AT-OBJ-34 | Supprimer un objectif lié à deux habitudes | Objectif et données propres effacés ; habitudes intactes. |
| AT-OBJ-35 | Tentative de liaison privée → publique, coffre ouvert puis fermé | Refus dans les deux états, aucune trace publique. |
| AT-OBJ-36 | Arrêt chrono répété ou rechargement après arrêt | Un seul crédit. |
| AT-OBJ-37 | Chrono 23 h 50–00 h 20, lien débutant le lendemain | 10/20 min côté Habitudes ; seules 20 min côté Objectif. |
| AT-OBJ-38 | Échec d'écriture en cours de contribution | Aucune confirmation erronée ; restauration/cohérence vérifiable. |
| AT-OBJ-39 | Export, restauration et import répété | Historique cohérent, aucun doublon. |
| AT-OBJ-40 | Ancien objectif au mode ambigu ou date de lien inconnue | Préservation, signalement, pas de reconstruction inventée. |
| AT-OBJ-41 | Défi mensuel ancien expiré | Période et résultat historique préservés, pas de prolongation ni conversion silencieuse. |
| AT-OBJ-42 | Valeur observée régresse ou dépasse la cible | Valeur et écart réels visibles ; barre éventuellement bornée. |
| AT-OBJ-43 | Une réalisation liée deux fois au même objectif, puis à un autre | Un crédit au premier objectif, un au second s'il est compatible. |
| AT-OBJ-44 | Gel de série sur attente non tenue | Aucun crédit de journée complète ni de régularité. |
| AT-OBJ-45 | Trois habitudes contributives complètes le même jour pour un objectif de jours | Une seule date créditée ; les trois provenances restent identifiables. |
| AT-OBJ-46 | Corriger une des trois réalisations complètes, puis corriger les deux autres en partielles | Le jour reste crédité tant qu'au moins une source admissible subsiste ; il est retiré après la dernière correction. |
| AT-OBJ-47 | Déclarer manuellement une date déjà créditée | Aucun nouveau jour ajouté ; informer de l'existence du crédit. |
| AT-OBJ-48 | Modification de méthode ou d'unité incompatible après saisie de données | Pas de réinterprétation ; proposer un nouvel objectif, préserver l'historique. |
| AT-OBJ-49 | Conversion compatible minutes/heures et changement de cible sur objectif actif | Résultat converti sans altérer les sources ; cible avant/après et effet traçables. |
| AT-OBJ-50 | Modifier la cible ou l'échéance après clôture | Réouverture ou nouvel objectif pour le nouveau suivi ; clôture précédente non réécrite. |
| AT-OBJ-51 | Régularité 24/30 et 4/5, chacune sur 30 attentes initialement prévues | 80 % dans les deux cas ; couvertures respectives 30/30 et 5/30, avertissement sur couverture partielle. |
| AT-OBJ-52 | Objectif du 15 janvier au 15 avril, quota mensuel et lien valable sur toute la fenêtre | Janvier et avril exclus ; février et mars seuls potentiellement évaluables après clôture, exclusions visibles. |
| AT-OBJ-53 | Lien hebdomadaire commençant un mercredi, puis semaine suivante entière avec pause de deux jours | Première semaine exclue de la régularité définitive ; seconde évaluée par le quota ajusté Habitudes, sans double prorata. |
| AT-OBJ-54 | Fenêtre close sans attente évaluable ; puis cas avec seuil atteint et couverture partielle légitime | Premier cas : aucun résultat de réussite ; second : résultat calculé avec réserve de couverture avant confirmation, sans seuil de couverture inventé. |
| AT-OBJ-55 | Habitude publique contributive devenant privée, objectif antérieurement clôturé | Confirmation et coupure des liens publics ; aucune preuve privée accessible depuis les vues publiques ; objectif préservé, résultat indépendant conservé ou preuve dépendante signalée non vérifiable sans divulgation. |
| AT-OBJ-56 | Échec pendant le passage au privé | Aucun changement de confidentialité annoncé comme réussi alors que des traces publiques subsistent. |
| AT-OBJ-57 | Migration d'un défi compatible, puis répétition de l'opération | Correspondance vérifiée ; pas de défi concurrent, de double crédit ou de double badge ; originaux protégés jusqu'à validation. |
| AT-OBJ-58 | Défi dont la règle historique ou le badge ne peut être rapproché de manière fiable | Aucune conversion forcée ; historique conservé et signalé ; ne pas inventer de résultat. |

Ces 58 scénarios décrivent les résultats attendus, pas des tests automatisés exécutés. Les tests techniques, migrations sur données représentatives et tests d'usage restent à réaliser.

## 9. Arbitrages complémentaires approuvés et dépendances avant v1.0

| ID | Décision approuvée | Intégration |
|---|---|---|
| A-OBJ-01 | Une seule journée civile créditée par objectif de journées, même en présence de plusieurs sources. | § 2.3 ; AT-OBJ-45–47. |
| A-OBJ-02 | Historique préservé ; cible et échéance révisables, méthode et unité incompatibles protégées. | § 2 ; AT-OBJ-48–50. |
| A-OBJ-03 | Régularité et couverture distinctes ; périodes de quota tronquées exclues ; absence de seuil minimal arbitraire. | § 2.5 ; AT-OBJ-51–54. |
| A-OBJ-04 | Transition public → privé sans fuite, avec confirmation et traitement des liens/traces. | § 3 ; AT-OBJ-55–56. |
| A-OBJ-05 | Nouveaux défis intégrés progressivement aux modèles ; historiques et badges conservés jusqu'à migration vérifiée. | § 6 ; AT-OBJ-57–58. |

Les cinq arbitrages sont approuvés ; il ne reste pas de vote fonctionnel sur leur principe. La version 0.2 n'est toutefois pas une validation technique :

- **Habitudes :** vérifier les tests des quotas, règles historiques et corrections, et reporter les règles communes de liaison dans la révision coordonnée de HABILITY-01. Un gel n'est jamais une réalisation ; ses modalités de série ne changent pas les résultats des objectifs.
- **Confidentialité :** concevoir la transition public → privé, l'isolation des traces et le traitement des copies sans fuite ; ne pas rendre cette transition disponible avant de garantir son intégrité.
- **Motivation :** préciser la politique des badges globaux, notamment pendant les migrations et les suppressions.
- **Conception technique et tests :** choisir le modèle de contribution, définir la migration sur données réelles, tester les scénarios et l'expérience de couverture. Les nouvelles précisions opérationnelles (notamment le détail de la couverture par fréquence et l'avertissement à la clôture) explicitent les arbitrages sans seuil supplémentaire imposé.

Le module ne doit pas imposer d'architecture avant ces vérifications. La liste légère de tâches ponctuelles reste distincte ; elle fera l'objet du prochain audit fonctionnel.


### Addendum de consolidation — 27 décembre 2026

- La suppression de l’objectif efface atomiquement ses étapes, relevés et bilans. Les habitudes, tâches indépendantes et leurs données sont conservées.
- Une habitude supprimée ne contribue plus à aucun objectif, actif ou clôturé. Un résultat qualitatif dépourvu de source est indisponible ; une mesure indépendante reste exploitable. Une source supprimée est signalée dans le détail. La clôture n’est pas annulée implicitement. Les nouveaux objectifs clôturés enregistrent leur date de clôture ; les anciennes dates absentes ne sont pas inventées.
- Les sauvegardes antérieures restent restaurables. Un objectif supprimé peut donc éventuellement réapparaître lors de la restauration explicite d’une ancienne sauvegarde.
