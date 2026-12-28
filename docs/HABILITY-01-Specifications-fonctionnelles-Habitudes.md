# Hability — Module 01 : Habitudes

**Version :** 0.2 — arbitrages fonctionnels approuvés ; vérifications et dépendances restantes  
**Date :** 26 décembre 2026 ; précision S01 du 27 décembre 2026  
**Périmètre :** comportements métier et parcours, sans choix de maquette ni refonte du code.

## Préambule — décisions et statut

Hability aide le grand public à atteindre ses objectifs personnels grâce à des actions régulières. Une habitude est récurrente ; une tâche est ponctuelle ; un objectif représente un résultat. Ces trois concepts ont des règles et des indicateurs distincts.

| Groupe | Décisions validées | Traitement |
|---|---|---|
| Prioritaire | H01–H04, H07, H08, H10, H12 | Création, suivi, moment/rappel, réalisation partielle, gestion et fiabilité |
| À approfondir | H06, H09, H11 | Fréquences, régularité et séries, association à un objectif personnel |
| Évolution ultérieure | H05 | Réduire ou abandonner une habitude ; ne bloque pas la livraison des autres décisions |

Les arbitrages **P-01 à P-07** ont été approuvés au terme de la discussion ; P-06 reste provisoire et doit être vérifié sur toutes les fréquences. P-05 adopte le quota proportionnel ajusté et remplace la neutralisation systématique de la v0.1. Les règles de liaison et de contribution aux objectifs, ainsi que les cas limites explicitement signalés, restent à finaliser avant la v1.0. Les tâches ponctuelles n'entrent pas dans le calcul de régularité des habitudes.

| Arbitrage | Statut |
|---|---|
| P-01 — Chronomètre | Validé : sessions multiples successives, une seule session ouverte, répartition à minuit |
| P-02 — Bonus | Validé : valorisés séparément, n'augmentent pas le taux de régularité |
| P-03 — Modification | Validé : prospective, prochaine période par défaut pour les quotas |
| P-04 — Suppression | Validé : effacement des données associées ; impacts sur objectifs et sauvegardes à préciser |
| P-05 — Quotas interrompus | Validé : prorata et arrondi au plus proche, seuil dérivé du quota, réussite initiale préservée ; S01 : plafonnement préalable de la cible mensuelle à la durée civile |
| P-06 — Gels | Validé provisoirement : seuil 7, réserve maximale 2 ; tests des quotas requis |
| P-07 — Données héritées | Validé : aucune reconstruction historique inventée |

---

## 1. Création et configuration

### 1.1. Création rapide

| ID | Exigence fonctionnelle | Critère d'acceptation |
|---|---|---|
| HAB-C01 | Créer une habitude avec son seul nom. | « Lire » peut être enregistré sans ouvrir d'autre section. |
| HAB-C02 | Interpréter une phrase lorsque ses éléments sont reconnus. | « Lire 20 pages chaque jour » propose le nom, la quantité, l'unité, la cible et le rythme ; les éléments non reconnus sont conservés dans le texte. |
| HAB-C03 | Afficher les réglages inférés et permettre de les corriger. | L'utilisateur peut modifier une interprétation ou réintégrer un mot dans le nom avant enregistrement. |
| HAB-C04 | Proposer des modèles facultatifs. | Un modèle préremplit le formulaire mais reste modifiable ; aucun modèle n'est imposé. |
| HAB-C05 | Modifier les paramètres sans perte de saisie ni interprétation silencieuse. | Renommer une habitude existante ne modifie pas automatiquement son type ou sa fréquence ; quitter une saisie modifiée demande confirmation. |
| HAB-C06 | Confirmer la création et prévenir si la première réalisation est prévue plus tard. | Le message précise la prochaine occurrence si l'habitude n'est pas attendue aujourd'hui. |

Les suggestions ne sont pas une source d'autorité : la valeur explicitement choisie par l'utilisateur prévaut. Le système ne transforme pas automatiquement une tâche ponctuelle en habitude.

### 1.2. Paramètres de configuration

| Paramètre | Valeur initiale proposée | Règle |
|---|---|---|
| Nom | Vide | Obligatoire, texte non vide après nettoyage |
| Fréquence | Tous les jours | Modifiable, avec historique des règles |
| Mode de suivi | Fait / non fait | Modifiable sous réserve de préserver le passé |
| Cible et unité | Sans objet | Obligatoires si le mode le nécessite ; nombres valides, cible strictement positive pour une habitude à construire |
| Moment | À tout moment | Matin, après-midi, soir ou à tout moment ; indépendant du rappel |
| Rappel | Aucun | Facultatif, à une heure locale ; expliquer la limite actuelle de la PWA ouverte |
| Date de début | Aujourd'hui | Facultative à modifier ; ne pas confondre avec la date technique de création |
| Date de fin | Aucune | Facultative ; dernière journée incluse, jamais antérieure au début |
| Catégorie | Aucune | Facultative, libre ou suggérée |
| Icône et couleur | Suggestions automatiques | Facultatives à personnaliser, aucun choix préalable obligatoire |
| Objectif personnel lié | Aucun | Facultatif ; règles de contribution définies dans le module Objectifs |

**Organisation :** nom, fréquence, suivi, moment et rappel sont accessibles sans détour ; dates, catégorie, apparence et liens sont des options avancées. Aucun réglage non pertinent ne doit être affiché pour un mode qui n'en a pas besoin.

### 1.3. Fréquences prises en charge

| Fréquence | Unité attendue | Exemple / règle |
|---|---|---|
| Quotidienne | Une journée civile | Tous les jours entre début et fin |
| Jours spécifiques | Une journée sélectionnée | Mardi, jeudi, samedi ; les autres jours sont libres |
| Quota hebdomadaire | N journées distinctes par semaine (entier 1–7) | 3 jours par semaine, du lundi au dimanche |
| Quota mensuel | N journées distinctes par mois civil (entier 1–31, cible applicable plafonnée à la durée du mois) | 4 jours dans le mois, sans jour imposé |
| Intervalle fixe | Une journée tous les N jours (entier ≥2 ; pour 1, choisir Tous les jours) | Tous les 3 jours à partir d'une date d'ancrage ; effectuer l'action en retard ne décale pas le calendrier |

Les quotas comptent des **journées distinctes**, non le nombre de sessions : trois séances le lundi constituent une seule journée qualifiée. Les jours au-delà d'un quota atteint sont des réalisations bonus. Refuser les valeurs ou calendriers impossibles ; au moins un jour pour les jours spécifiques. S01 : conserver le quota mensuel configuré de 1 à 31 jours ; calculer la cible réellement applicable à chaque mois (28, 29, 30 ou 31 jours) sans modifier la configuration ni les résultats clôturés. Expliquer le plafond à l'utilisateur. Les ajustements de P-05 interviennent ensuite une seule fois.

### 1.4. Modes de suivi

| Mode | Donnée enregistrée | Critère de validation complète |
|---|---|---|
| Validation simple | Confirmation explicite | Fait |
| Quantité | Total journalier dans une unité définie | Total supérieur ou égal à la cible applicable |
| Durée | Temps journalier enregistré manuellement et/ou au chronomètre | Total supérieur ou égal à la cible applicable |
| Routine | Identifiants des étapes cochées et version des étapes attendues | Toutes les étapes attendues ce jour sont cochées |

**H05 — évolution ultérieure :** suivi à limiter ou à abandonner, avec déclaration explicite de la valeur (zéro inclus) ou journée sans comportement, seuil maximal, et distinction entre zéro déclaré et absence de saisie. Aucun jour ne doit être déclaré réussi automatiquement par absence de données. Les règles spécifiques de séries, fréquence et motivation de ce mode feront l'objet d'un complément avant son développement.

---

## 2. Suivi quotidien

### 2.1. Parcours et actions

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| HAB-S01 | Consulter les habitudes prévues, sans les tâches ponctuelles dans leur compteur. | Les habitudes et tâches ont leurs propres listes et compteurs. |
| HAB-S02 | Valider ou dévalider une habitude simple en un geste. | La liste, les compteurs et le détail reflètent le même état. |
| HAB-S03 | Ajouter plusieurs quantités ou durées au cours d'une journée. | 5 + 7 pages donne 12 pages ; le journal garde un seul total journalier cohérent. |
| HAB-S04 | Corriger un total et annuler une action réversible. | Remplacer 12 par 10 n'ajoute pas 10 ; une correction reste modifiable. |
| HAB-S05 | Saisir une durée ou utiliser le chronomètre dans le même mode. | Une session de 15 min manuelle et une de 20 min au chrono donnent 35 min, sans doublon. |
| HAB-S06 | Cocher et décocher chaque étape d'une routine. | 2 étapes sur 3 affichent 2/3 et une réalisation partielle. |
| HAB-S07 | Modifier une journée passée sans changer sa règle historique. | La correction recalcule les indicateurs sur la base de la règle de ce jour. |
| HAB-S08 | Ajouter, lire, modifier ou effacer une note indépendamment de la validation. | Une note sur une journée non réalisée ne la valide pas. |
| HAB-S09 | Reconnaître les réalisations au-delà de la cible ou en dehors du rythme. | Elles restent visibles dans l'historique comme bonus ; règles de calcul en partie 4. |
| HAB-S10 | Afficher un retour d'enregistrement ou d'erreur et proposer une correction. | Un échec d'écriture ne laisse pas une validation faussement confirmée. |

### 2.2. Chronomètre

L'utilisateur peut démarrer, mettre en pause, reprendre, arrêter ou annuler une session. Le temps crédité est celui réellement enregistré, hors pauses ; un arrêt répété ne peut pas l'ajouter deux fois. Une correction reste possible. Un chrono visible ne constitue pas à lui seul une réalisation enregistrée.

**P-01 — validé :** autoriser plusieurs sessions quotidiennes successives et la saisie manuelle, sans rendre le chronomètre obligatoire. Une seule session chronométrée peut être ouverte à la fois dans l'application, même lorsqu'elle est en pause ; avant de démarrer une autre session, terminer ou annuler la précédente. L'état doit être récupérable après fermeture de l'application ; ne pas promettre une exécution ou une alerte en arrière-plan non supportée. Une session traversant minuit est automatiquement répartie entre les journées civiles traversées, en fonction des segments effectivement chronométrés, hors pauses. Exemple : 23 h 50–00 h 20 sans pause donne 10 min au premier jour et 20 min au second. Les durées sont corrigeables et le cumul ne peut être crédité deux fois, y compris après rechargement ou arrêt répété. Conserver la possibilité d'un arrêt automatique à la cible, avec comportement explicite pour l'utilisateur. Les tests doivent couvrir les changements de date et de fuseau, ainsi que les chronomètres publics/privés sans divulguer l'identité d'une habitude privée verrouillée.

### 2.3. États journaliers : ne pas confondre attente et résultat

Un état de planification et un résultat mesuré sont deux dimensions distinctes. Une pause ne supprime pas une quantité déjà enregistrée. Une réalisation bonus ne rend pas le jour obligatoire rétroactivement.

| Situation | Compte comme attente ? | Compte comme réussite de régularité ? | Effet sur la série |
|---|---|---|---|
| Réalisée sur un jour attendu | Oui | Oui | Avance |
| Partielle sur jour attendu, journée clôturée | Oui | Non (effort conservé et visible) | Incomplète ; gel éventuel |
| Non réalisée sur jour attendu, journée clôturée | Oui | Non | Gel éventuel ou rupture |
| À faire / en cours aujourd'hui | Oui pour le compteur du jour | Pas encore dans le taux final | Ne rompt pas avant la clôture |
| Volontairement passée | Non | Non | Ne rompt pas, ne fait pas avancer |
| En pause | Non | Non | Ne rompt pas, ne fait pas avancer |
| Non prévue | Non | Non | Aucun |
| À venir / avant le début / après la fin | Non | Non | Aucun |
| Réalisée alors que non attendue | Non | Non (bonus visible séparément) | Aucun ; P-02 |

Une journée volontairement passée est une exception explicite pour une seule date ; une pause est une période datée d'interruption. Les deux sont affichées séparément, même si leur effet sur les séries et la régularité est similaire. Un gel de série protège la continuité mais ne transforme pas un échec en réussite. Le système ne marque pas une journée future comme non réalisée.

**P-02 — validé :** un effort effectué un jour libre, passé ou en pause ne modifie ni le numérateur ni le dénominateur du taux de régularité et n'avance pas une série à jours fixes. La réalisation intégrale reste visible dans les totaux d'activité et peut être créditée au quota d'une période évaluée si elle est réalisée un jour admissible. Pour un jour passé ou en pause, elle reste bonus ; rectifier explicitement le statut si l'utilisateur souhaite rendre ce jour admissible. Les réalisations au-delà du quota sont également des bonus (3/3 et 2 bonus pour cinq jours réalisés sur quota 3). Les bonus peuvent alimenter un objectif personnel si ses règles de contribution l'autorisent ; ils ne sont pas comptés une deuxième fois. Cette règle diffère de certains comportements actuels où un jour fait malgré une pause est compté.

---

## 3. Cycle de vie

### 3.1. États de l'habitude et transitions

| État | Description | Actions possibles |
|---|---|---|
| Planifiée | Date de début future, aucune attente avant celle-ci | Modifier, démarrer plus tôt, archiver |
| Active | Suivi en vigueur ; jours libres possibles | Modifier, suivre, passer un jour, mettre en pause, terminer, archiver |
| En pause | Interruption volontaire datée | Reprendre, modifier la date de reprise, archiver |
| Terminée | Période clôturée par date de fin ou décision explicite | Consulter, prolonger/reprendre, archiver |
| Archivée | Retirée des listes de suivi actives, historique conservé | Consulter, réactiver, supprimer selon règles |

La date de début, la date de fin et les périodes de pause/archivage déterminent les attentes, sans effacer les enregistrements passés. L'archivage n'est pas une suppression ; l'état actif n'est pas synonyme de « prévue aujourd'hui ».

### 3.2. Exigences

- **HAB-L01 :** passer une date individuelle sans supprimer ses notes ou mesures ; possibilité d'annuler la décision.
- **HAB-L02 :** mettre en pause à partir d'une date, avec reprise datée ou indéterminée. Ne pas déclencher de rappels pendant la pause.
- **HAB-L03 :** reprendre sans créer de jours manqués durant l'interruption.
- **HAB-L04 :** terminer ou archiver en conservant les résultats historiques et leurs contextes ; réactiver sans exiger rétroactivement des réalisations pendant l'interruption.
- **HAB-L05 :** regrouper les états de cycle de vie dans « Gérer mes habitudes », accessible depuis Aujourd'hui, avec filtres, tri, modification et reprise.
- **HAB-L06 :** distinguer clairement archivage, suppression et effets sur les objectifs liés et les données personnelles.

**P-03 — validé :** passer une journée, suspendre, reprendre et archiver prennent effet à la date indiquée. Une confirmation doit décrire l'effet sur une journée déjà renseignée et sur les liens avec des objectifs. Une modification de configuration s'applique aujourd'hui ou à une date future ; une journée déjà renseignée conserve sa configuration initiale. Pour un changement de quota hebdomadaire ou mensuel, appliquer la nouvelle règle à la prochaine période par défaut. Le cas d'un changement immédiat explicitement demandé à l'intérieur d'une période (notamment entre deux fréquences différentes) nécessite une règle de découpage et d'évaluation à finaliser avant de permettre ce parcours ; aucune redistribution implicite des attentes. Seule une correction historique explicite peut modifier le passé, avec effet présenté avant confirmation.

**P-04 — validé avec adaptation :** l'archivage retire l'habitude du suivi actif mais conserve son historique, les statistiques de ses périodes actives et la possibilité de réactivation. La suppression définitive nécessite une confirmation explicite ; elle efface l'habitude, ses enregistrements et notes associés et retire leurs contributions aux statistiques. Les références vers les objectifs doivent être mises à jour sans lien orphelin ni suppression implicite de l'objectif lui-même. Distinguer badges propres à l'habitude, badges globaux et copies historiques ; la politique de maintien des badges globaux et les effets précis sur la progression des objectifs liés sont à finaliser avec les modules concernés. Informer si des sauvegardes peuvent encore contenir des données effacées de la base active ; ne pas promettre un effacement de toutes les copies. Une sauvegarde vérifiée est nécessaire avant toute migration susceptible d'effacer des données.

---

## 4. Statistiques et motivation

### 4.1. Taux de régularité : définition commune

Pour une fenêtre et une habitude, calculer les réussites complètes dans les attentes **évaluables** de la fenêtre. Formule :

```text
Régularité = 100 × nombre d'attentes réussies / nombre d'attentes évaluables
```

Une attente est une journée prévue (rythme fixe) ou une journée qualifiée requise (quota flexible). Une réalisation partielle est visible mais non comptée comme complète. Une période sans attente évaluable affiche « — » / « Pas encore de données », et non 0 %. Le taux est arrondi uniquement pour affichage. Un gel ne modifie pas le taux. Les statistiques historiques doivent inclure les habitudes archivées pour les périodes où elles étaient actives, sauf suppression explicite selon P-04.

### 4.2. Fréquences fixes

Pour les jours quotidiens, spécifiques et intervalles fixes :

1. Déterminer les dates prévues selon la version historique de la fréquence.
2. Retirer les jours hors période d'activité, volontairement passés, en pause ou archivés.
3. Ne compter dans le taux final que les journées clôturées ; afficher les réalisations d'aujourd'hui dans le compteur live distinct.
4. Compter une réussite si la cible historique a été atteinte ; une journée partielle ou non réalisée reste une attente non réussie.

Exemple : une habitude prévue lundi, mercredi, vendredi ; deux jours réussis, vendredi non réalisé : **2/3 = 66,7 %**, et non 2/7. Si vendredi est volontairement passé, **2/2 = 100 %** avec l'exception explicitement affichée. Si lundi non prévu est réalisé pour une autre habitude, ce bonus ne change pas son taux.

### 4.3. Quotas hebdomadaires et mensuels — P-05 validé

Une semaine va du lundi au dimanche, un mois du premier au dernier jour civil. L'évaluation définitive est effectuée à la clôture. Soit Q le quota configuré applicable selon sa version historique, Jt le nombre de jours de la période civile, Qp = min(Q, Jt) le quota initial applicable à cette période (plafond civil S01), Jd le nombre de jours admissibles (dans la période d'activité, hors pauses, journées volontairement passées et archivage), R le nombre de jours admissibles entièrement réalisés. Un simple oubli ou un effort partiel ne réduit pas Jd. Les dates d'exclusion qui se chevauchent ne sont retirées qu'une fois.

```text
Qp = min(Q, Jt)                        # Plafond civil avant P-05
Si R >= Qp : Qa = Qp                    # Préserver la cible de période réussie
Sinon : Qa = arrondi(Qp × Jd / Jt)      # Au plus proche, 0,5 vers le haut
Si Qa = 0 : période non évaluée
Sinon :
  Réussites = min(Qa, R)
  Attentes = Qa
  Régularité = 100 × Réussites / Qa
  Bonus admissibles = max(0, R - Qa)
```

- 3 jours par semaine, réussis lundi, mercredi et samedi : 3/3, 100 %. Les quatre autres jours n'ont pas de statut d'échec.
- 3 jours par semaine, 2 jours réussis à la clôture : 2/3, 66,7 % ; une seule attente non remplie, non cinq jours manqués.
- 3 jours par semaine, 5 jours réussis : 3/3, 100 % et deux jours bonus.
- Mercredi, 1 jour sur 3 réalisé : afficher **1/3 cette semaine** et le temps restant, pas un échec définitif de la semaine.
- 4 jours par mois, 3 jours réussis à la clôture : 3/4, 75 %.

**Cas d'un quota de 3 jours par semaine non encore entièrement atteint :**

| Jours disponibles | Quota ajusté | Conséquence |
|---:|---:|---|
| 7 | 3 | Quota normal |
| 6 | 3 | Une courte pause ne neutralise ni ne réduit systématiquement le quota |
| 5 | 2 | Ajustement proportionnel |
| 4 | 2 | Ajustement proportionnel |
| 3 | 1 | Ajustement proportionnel |
| 2 | 1 | Évaluation possible ; faible couverture à signaler |
| 1 | 0 | Période non évaluée |
| 0 | 0 | Période non évaluée |

**Exemples et cas limites :**

- 3 jours/semaine, 2 jours de pause, 2 réussites admissibles : 2/2, 100 %.
- 3 jours/semaine, 3 réussites puis une interruption : 3/3 conservé, même si le prorata réduirait la cible.
- 3 jours/semaine, une seule journée admissible avec une réussite : période non évaluée ; la réalisation reste dans l'historique.
- 4 jours par mois de 30 jours, 15 journées admissibles : quota ajusté 2 ; pour 31 jours et 15 journées admissibles, le même calcul donne 2. Les mois de 28, 29, 30 et 31 jours sont évalués avec leur durée réelle.
- S01 : quota configuré de 30 jours, février de 28 jours sans interruption : Qp = 28 ; 28 jours réussis donnent 28/28, 100 %. En février bissextile, Qp = 29 ; en mars, Qp = 30. Avec un jour de pause en février de 28 jours et 27 réussites admissibles : Qa = 27, 27/27, 100 %. Sans pause, une journée oubliée ne diminue pas le quota.
- Si Q = 1 et Jd/Jt = 0,5, le quota ajusté vaut 1 (arrondi des demis vers le haut) ; en dessous de 0,5, la période n'est pas évaluée.
- Les réalisations sur des journées non admissibles sont conservées et visibles comme bonus séparés selon P-02. Lorsque Qa = 0, toutes les réalisations demeurent visibles sans être utilisées dans le taux final.

Une période encore ouverte présente l'avancement, le quota ajusté **provisoire** et les jours disponibles ; l'utilisateur doit pouvoir comprendre pourquoi la cible évolue après une pause. Un oubli n'est jamais un motif de réduction du quota. Toute correction rétrospective d'une interruption doit être explicite et montrer son effet. Une période fortement tronquée peut rester évaluée lorsque Qa vaut au moins 1 : indiquer la couverture et éviter de présenter cette période comme directement comparable à une période complète. Si une fenêtre de statistiques découpe une période de quota, n'intégrer que les périodes de quota civiles entières et clôturées dans la fenêtre et indiquer cette couverture. Les changements de quota en cours de période suivent P-03 ; le résultat d'un changement immédiat entre fréquences différentes reste un cas limite à spécifier.

### 4.4. Agrégation et comparaison

- Agréger les réussites et les attentes de chaque habitude, puis calculer le ratio ; ne pas moyenner les pourcentages individuels non pondérés.
- Intégrer les quotas ajustés des périodes évaluables ; exclure les périodes non évaluables du numérateur et du dénominateur. Présenter quota configuré, quota initial applicable Qp si différent, quota ajusté, couverture et exceptions utiles.
- Afficher séparément le nombre total de journées réalisées (bonus inclus), les efforts partiels et l'activité des objectifs/tâches.
- Un changement de fréquence ne doit pas changer les attentes des périodes historiques clôturées. Les comparaisons de périodes s'appuient sur les mêmes règles et la même couverture, ou signalent leur différence.

### 4.5. Séries, gels et badges

La régularité est l'indicateur principal ; les séries restent complémentaires. Pour les fréquences fixes, une série compte les occurrences prévues successives satisfaites. Elle ne croît pas les jours libres et ne casse pas en pause. Pour les quotas, conserver provisoirement les séries en occurrences ; un quota insuffisant produit Qa moins le nombre de réussites créditées seulement à la clôture d'une période évaluable, sans inventer un échec propre à un jour libre. Une période non évaluée ne rompt pas une série et ne consomme pas de gel. Le traitement chronologique des occurrences, de l'attribution et de la consommation des gels dans ces périodes doit être vérifié avant d'implémenter la nouvelle règle ; ne pas générer de ruptures provisoires pendant une période ouverte. La pertinence de séries exprimées en semaines/mois réussis et des différents mécanismes de motivation sera discutée au module Motivation.

**P-06 — validé provisoirement :** un gel gagné chaque 7 occurrences consécutives complètes, réserve maximale de 2 ; une attente non tenue peut consommer un gel, sans compter comme réussite. Une période en cours ne consomme pas un gel. Aucun gel consommé sur un jour libre, passé ou en pause. Les badges acquis restent conservés dans les cas ordinaires, sous réserve des règles de suppression définitive P-04. Toute modification de sémantique doit être testée avec les historiques, les badges et les sauvegardes ; préparer une stratégie de migration et présenter son effet avant activation. Vérifier spécifiquement les quotas ajustés, les bonus, les périodes non évaluées et les changements de fréquence.

---

## 5. Règles métier et fiabilité

### 5.1. Invariants fonctionnels

| ID | Règle |
|---|---|
| RM-H01 | Une habitude et une date civile locale ont un seul enregistrement journalier de référence. Les sessions cumulées ne doivent pas créer de doublons. |
| RM-H02 | Une note seule, une valeur absente ou une absence de journal ne constituent jamais une réussite. |
| RM-H03 | Une valeur partielle n'est jamais transformée automatiquement en validation complète par une modification ultérieure. |
| RM-H04 | Le type, la cible, l'unité, les étapes attendues, la fréquence et la période d'activité applicables à une date passée doivent être reconstructibles, même sans journal ce jour-là. |
| RM-H05 | Une modification de configuration est prospective. Seule une correction explicite de l'historique ou une correction de bug/migration validée peut modifier un verdict passé. |
| RM-H06 | Le résultat calculé est identique dans Aujourd'hui, fiche, historique, objectifs, statistiques et badges pour une même règle et date. Les agrégats spécifiques peuvent appliquer des filtres distincts documentés. |
| RM-H07 | Les quantités cumulées, durées et états de routine restent cohérents après annulation, rechargement, correction et reprise. |
| RM-H08 | Les écritures liées sont atomiques lorsque nécessaire ; une erreur n'est pas présentée comme un succès. |
| RM-H09 | Les sauvegardes/imports respectent les invariants, les versions historiques et les références ; aucune donnée incompatible n'est remplacée sans validation. |
| RM-H10 | La date de réalisation est une date civile locale distincte de l'instant technique d'enregistrement. Les calculs utilisent une date de référence explicite ; minuit et les changements de fuseau sont testés. |
| RM-H11 | Les données privées suivent les mêmes règles applicables sans fuite de contenu déchiffré dans les écrans, exports ou notifications publics. |

**P-07 — validé :** si le mode, la cible ou l'état historique ne peut pas être reconstitué de façon fiable, ne pas fabriquer une valeur. Préserver les données d'origine, identifier les informations manquantes, éviter les recalculs trompeurs, documenter les valeurs de repli uniquement lorsqu'elles sont justifiables, mesurer l'impact sur les verdicts et autoriser une migration seulement après sauvegarde et validation. Informer l'utilisateur lorsque certaines statistiques ne sont pas reconstructibles ; afficher une indisponibilité plutôt qu'un 0 %, une réussite ou une cible arbitraire.

### 5.2. Points TECH de l'audit : statut des preuves

Ces points proviennent de l'audit antérieur dans le dépôt local. Ils ne sont pas indépendamment validés par un tiers et ne constituent pas tous des bugs démontrés. Les sources et le test ciblé ci-dessous permettent de préparer leur confirmation.

| ID | Observation | Niveau de preuve / vérification à effectuer |
|---|---|---|
| TECH-01 | Transition quantitatif → validation simple peut valider à tort un ancien log partiel. | **Reproduit par appel direct** de `isDayComplete` (`src/lib/tracking.ts`) sur un log 5/20 : `false` avec suivi quantitatif, `true` avec suivi simple. Ajouter test DB et parcours complet avant correction ; couvrir toutes les transitions. |
| TECH-02 | L'index composé des logs n'est pas déclaré unique. | Lu dans `src/db/db.ts` ; vérifier le cas de doublons importés et les écritures concurrentes ; ne pas assimiler l'absence de contrainte à des doublons déjà présents. |
| TECH-03 | L'écran de statistiques principal charge les habitudes actives seulement. | Lu dans `src/components/stats/StatsScreen.tsx` ; vérifier l'effet exact de l'archivage sur tous les agrégats. |
| TECH-04 | Archivage booléen sans période historique explicite. | Lu dans `src/db/types.ts`, `src/hooks/useHabits.ts` ; tester archivage puis réactivation et impact sur les intervalles. |
| TECH-05 | Suppression de la ligne Habit avec conservation volontaire de logs et badges. | Lu dans `src/hooks/useHabits.ts` ; vérifier cohérence des liens, exports et consentement, puis arbitrer selon P-04. |
| TECH-06 | Rappels limités à l'exécution de l'application ouverte. | Limite documentée dans `src/hooks/useReminders.ts` ; vérifier sur PWA installée et informer avant activation. Ce n'est pas une panne démontrée. |
| TECH-07 | Accueil volumineux et fortement orchestrateur. | Observation de structure dans `src/components/checkin/HomeScreen.tsx` ; mesurer les performances et responsabilités avant toute refonte. Taille ≠ bug. |

Le document `docs/streak-badges-spec.md` décrit des choix historiques de séries et badges et ne couvre pas intégralement les évolutions récentes. Il reste inchangé ; après validation des arbitrages, réconcilier ce référentiel avec les présentes règles avant de toucher au code.

### 5.3. Cas d'acceptation et de non-régression

| Cas | Situation | Résultat attendu |
|---|---|---|
| AT-01 | Créer « Lire » avec les défauts | Habitude simple quotidienne enregistrée. |
| AT-02 | Phrase « Lire 20 pages chaque jour » puis correction à 15 | Valeur corrigée utilisée ; paramètres visibles. |
| AT-03 | Ajouter 5 puis 7 pages, corriger à 10 | Un seul total de 10, cible historique inchangée. |
| AT-04 | Note seule sur un jour prévu | Note visible, réalisation non validée. |
| AT-05 | 5/20 pages puis passage en suivi simple | Ancienne journée demeure partielle. |
| AT-06 | Cible 20 → 10 et unité modifiée | Anciens journaux gardent leur unité/cible et verdict historique. |
| AT-07 | Routine 2/3 puis ajout/retrait d'étapes | Ancien résultat et liste attendue restent reconstruisibles. |
| AT-08 | 15 min manuel + 20 min chrono, double arrêt tenté | 35 min, sans doublon ; pause non créditée. |
| AT-09 | Lun/mer/ven, 2 réalisés | 2/3 après clôture ; autres jours sans échec. |
| AT-10 | Quota 3/semaine, 5 jours réalisés | 3/3, deux bonus ; aucun taux > 100 %. |
| AT-11 | Quota 3/semaine, 2 réalisés, période en cours puis close | 2/3 live, puis 2/3 final seulement à la clôture. |
| AT-12 | Pause, journée passée, jour libre et jour manqué | États différenciés ; seul jour attendu manqué pénalise selon fréquence. |
| AT-13 | Quota 3/semaine, deux jours de pause, 2 réussites | 2/2, 100 % à la clôture, couverture 5/7 ; aucune pénalité rétroactive avant la pause. |
| AT-14 | Jour attendu manqué avec gel | Série protégée, taux de régularité inchangé par le gel. |
| AT-15 | Archivage puis réactivation | Aucune attente durant le retrait ; historique antérieur visible. |
| AT-16 | Pas d'attente évaluable | « — », pas de faux 0 % ou 100 %. |
| AT-17 | Session 23 h 50–00 h 20 sans pause, rechargement/arrêt répété | 10 min au premier jour, 20 min au second, aucun crédit en double. |
| AT-18 | Import avec doublon de date ou règle incomplète | Refus explicite ou migration validée avant remplacement ; pas de perte silencieuse. |
| AT-19 | Rappel désactivé, moment matin | Habitude classée le matin sans demander la permission de notification. |
| AT-20 | Tâche ponctuelle terminée | Aucun effet sur la régularité, les séries ou les badges d'habitudes. |
| AT-21 | Échec d'écriture et annulation | État affiché cohérent avec données réellement enregistrées, feedback visible. |
| AT-22 | Habitude privée et export public | Aucun contenu privé déchiffré dans l'export public. |
| AT-23 | Quota 3/semaine, un jour de pause, 2 réussites | Quota 3, 2/3 : une interruption courte ne réduit pas forcément la cible. |
| AT-24 | Quota 3/semaine, une seule journée admissible réalisée | Quota 0, période non évaluée ; réalisation conservée. |
| AT-25 | Quota 3/semaine atteint avant une pause | Quota initial 3 conservé ; réussite 3/3. |
| AT-26 | Quota mensuel, mois de 28/29/30/31 jours et interruptions | Appliquer la durée réelle, vérifier demi arrondi vers le haut et couverture. |
| AT-27 | Quota 3/semaine, oubli non déclaré | Le jour reste admissible ; aucune réduction artificielle du quota. |
| AT-28 | Quota interrompu, période encore ouverte | Progression et quota ajusté provisoires ; aucun gel consommé avant la clôture. |
| AT-29 | Chronomètre ouvert en pause, tentative de lancement d'un autre | Demander de terminer ou annuler la session ouverte ; pas de second chrono. |
| AT-30 | Pause à minuit, puis reprise le lendemain | Répartir uniquement les segments actifs entre dates civiles, sans crédit durant la pause. |
| AT-31 | Modification du quota en cours de semaine | Prendre effet par défaut à la prochaine période ; préserver le quota historique. |
| AT-32 | Suppression définitive confirmée d'une habitude | Supprimer données associées et retirer leurs contributions ; mise à jour des références sans objectif orphelin ni effacement implicite d'objectif. |
| AT-33 | Import avec anciennes cibles historiques manquantes | Préserver les données, signaler la statistique indisponible, ne pas inventer de cible. |
| AT-34 | Quota ajusté 2, 1 réussite, gel disponible | Une attente non tenue à la clôture ; gel éventuel, taux 1/2 inchangé. Vérifier l'ordre de calcul P-06. |
| AT-35 | Quota ajusté zéro et réserve de gels disponible | Aucun gel consommé ; série protégée sans ajouter une réussite. |
| AT-36 | Quota mensuel configuré à 30, mois de 28, 29, 30 et 31 jours | Cibles 28, 29, 30, 30 ; configuration conservée. |
| AT-37 | Quota configuré à 31, février de 28 jours, une pause déclarée et 27 réussites | Qp = 28 ; Qa = 27 ; 27/27. Aucun double ajustement. |
| AT-38 | Quota configuré à 31, février sans pause, 27 réussites sur 28 jours | 27/28 ; l'oubli ne réduit pas Qa. Une période historique clôturée ne change pas implicitement. |

Les cibles ergonomiques précédemment proposées (création simple en moins de 15 secondes, validation en un geste, saisie prédéfinie en une ou deux interactions) sont des critères de test, pas des mesures déjà obtenues. Les seuils et préférences avancées seront vérifiés sur mobile et ordinateur.

### 5.4. Validation avant développement

1. Les sept arbitrages sont approuvés ; P-06 demeure provisoire jusqu'à vérification. Spécifier le cas limite des modifications de fréquence immédiates en cours de quota, sans redistribuer implicitement le passé.
2. Vérifier TECH-02 à TECH-07 par tests ciblés, y compris les gels sur les différents rythmes et les nouvelles règles P-01/P-05 ; étendre le test TECH-01 aux transitions et au stockage. Les cas d'acceptation sont des scénarios à exécuter, pas des tests déjà réalisés.
3. Définir les liens, contributions (bonus inclus si pertinent) et les conséquences exactes de la suppression avec le module Objectifs ; clarifier les badges globaux avec le module Motivation et le traitement des sauvegardes.
4. Synchroniser la documentation métier et préparer une migration sûre et sauvegardée des données existantes si nécessaire.
5. Valider la v1.0, concevoir l'interface à partir des exigences validées, puis implémenter et exécuter les tests métier, DB, de parcours et d'utilisabilité.

**Fin de la spécification v0.2.** Aucun changement du code ou des données applicatives n'a été effectué au titre de cette révision ; les tests d'acceptation de cette version restent à implémenter et exécuter.


### Addendum de consolidation — 27 décembre 2026

- **P-04.** La suppression de l’habitude publique et de ses journaux, défis et badges spécifiques est atomique. Les objectifs liés restent, y compris les clôturés ; le lien est retiré, les contributions dépendantes disparaissent et les mesures indépendantes sont conservées. Les badges globaux acquis restent des récompenses historiques. Les copies et exports déjà créés ne sont pas effacés par cette action ; le dialogue le précise.
- **P-06.** Le calcul des séries et gels s’appuie sur le quota ajusté P-05. Les réalisations éligibles sont créditées dans l’ordre, plafonnées au quota. Aucun déficit n’est imputé avant la clôture ; une fois close, le déficit de la période consomme autant de gels disponibles (puis rompt la série si nécessaire). Une période neutralisée ou non évaluable ne consomme rien. Les jours libres ne sont pas désignés comme manqués dans le calendrier de la période flexible. Les dates internes des gels sont des repères techniques, non des obligations quotidiennes.
- Les écrans et exports hérités utilisant les anciennes agrégations journalières doivent encore être alignés avant validation complète des statistiques.
