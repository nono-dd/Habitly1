# Hability — Module 05 : Progression, statistiques et motivation

**Version :** 0.1 — décisions PR01 à PR12 approuvées ; règles opérationnelles et migration à vérifier  
**Date :** 26 décembre 2026 ; précision S01 du 27 décembre 2026  
**Périmètre :** comportements, calculs, historique et motivation ; sans maquette définitive ni choix de stockage.  
**Dépendances :** [Habitudes v0.2](HABILITY-01-Specifications-fonctionnelles-Habitudes.md), [Objectifs v0.2](HABILITY-02-Specifications-fonctionnelles-Objectifs.md), [Tâches v0.1](HABILITY-03-Specifications-fonctionnelles-Taches-ponctuelles.md), [Aujourd'hui v0.1](HABILITY-04-Specifications-fonctionnelles-Aujourdhui.md) et futur module Confidentialité.

## 0. Vision et décisions approuvées

Progression aide l'utilisateur à comprendre ses engagements et ses efforts, et à reconnaître une évolution réelle, même irrégulière. Les statistiques ne mesurent ni la valeur d'une personne ni sa productivité générale. La régularité et les résultats personnels sont prioritaires ; les séries et récompenses sont complémentaires.

| ID | Décision approuvée | Sections |
|---|---|---|
| PR01 | Unifier statistiques, activité, réussites et bilans dans Progression. | 1, 6, 7 |
| PR02 | Privilégier régularité et évolution personnelle sans score global de développement personnel. | 2 |
| PR03 | Conserver 7, 30 et 90 jours, périodes civiles et couverture. | 2 |
| PR04 | Améliorer le calendrier et distinguer les états, bonus, gels et données inconnues. | 3 |
| PR05 | Séries secondaires, en unités adaptées aux fréquences. | 4 |
| PR06 | Gels : sept réalisations successives, réserve maximale deux, acquisition distincte de la série protégée et quotas jugés à la clôture. | 4 |
| PR07 | Conserver badges de séries, cumul et reprise ; arrêter les nouvelles acquisitions du badge Trio. | 5 |
| PR08 | Préserver les récompenses historiques avec règles de correction, archivage, suppression et migration. | 5, 8 |
| PR09 | Retirer les journées parfaites du premier plan et reporter les corrélations avancées. | 2, 7 |
| PR10 | Historique unifié filtrable, sans statistiques de performance des tâches. | 6 |
| PR11 | Harmoniser les bilans hebdomadaires, mensuels et annuels. | 7 |
| PR12 | Unifier les calculs et préserver la fiabilité des historiques. | 2–9 |

Ces décisions sont explicitement approuvées. PR06 précise la règle provisoire P-06 de HABILITY-01 au niveau fonctionnel, sans présumer que les tests des quotas ou la migration sont réussis. Les modalités de traitement chronologique, les cas de preuve de badges et la présentation des fenêtres sont détaillées ci-dessous comme règles opérationnelles à relire. La spécification technique existante `streak-badges-spec.md` décrit l'ancien comportement ; elle devra être mise en cohérence avant développement, sans réécrire silencieusement les anciennes acquisitions.

## 1. Organisation de l'espace Progression

| ID | Exigence |
|---|---|
| PRO-U01 | Accéder à Progression depuis la navigation principale, conformément à HABILITY-04. Les anciennes destinations Stats, Réussites, Activité et les bilans doivent rester retrouvables. |
| PRO-U02 | Proposer une vue de synthèse orientée vers la régularité, les réalisations et l'évolution par habitude. |
| PRO-U03 | Rendre accessibles depuis cette vue le détail des habitudes, le calendrier, l'historique, les réussites et les bilans, sans imposer tous leurs graphiques au chargement. |
| PRO-U04 | Distinguer les résultats des objectifs personnels, selon leur méthode, des efforts d'habitudes ; aucune moyenne ou somme de leurs pourcentages. |
| PRO-U05 | Afficher les états de chargement, vide, données insuffisantes et erreur distinctement ; ne pas assimiler absence de données à zéro. |
| PRO-U06 | Permettre une lecture mobile et ordinateur, des contrôles au clavier, des graphiques avec libellés et valeurs lisibles, et une alternative textuelle aux représentations uniquement colorées. |

Proposition de structure interne : Synthèse, Historique, Réussites, avec accès aux bilans depuis la synthèse et aux calendriers/détails par habitude. Il s'agit d'une organisation de contenu, pas d'un engagement sur des onglets internes ou une maquette précise. Les tâches demeurent consultables dans leur vue dédiée et, selon le contexte, dans l'historique ; elles n'ajoutent pas de carte de performance.

## 2. Indicateurs, fenêtres et couverture — PR02/03/09/12

### 2.1. Régularité et efforts

Pour une habitude et une fenêtre d'analyse, appliquer les règles historiques de HABILITY-01 (fréquence, type, cible, unité, routine, période d'activité, pauses, jours passés et archivage). Inclure les habitudes archivées pour les dates où elles étaient pertinentes. Exclure les habitudes définitivement supprimées conformément à P-04. Une note seule n'est pas une réalisation ; une réalisation partielle ne devient pas complète par l'effet d'une nouvelle cible.

**Régularité = 100 × somme des réussites créditées / somme des attentes évaluables.**

| Indicateur | Règle |
|---|---|
| Régularité par habitude | Nombre de réussites créditées / attentes évaluables selon la fréquence historique. |
| Régularité agrégée des habitudes | Somme des réussites / somme des attentes pour le périmètre choisi ; indicateur explicite des habitudes, non score personnel. |
| Réalisations complètes cumulées | Nombre de couples habitude/date distincts entièrement réalisés selon leur règle historique, y compris les réalisations volontaires hors rythme et les bonus complets. |
| Réalisations bonus | Présenter séparément les réalisations au-delà des attentes ou hors rythme selon P-02, sans augmenter le ratio ni la série. |
| Efforts partiels | Valeurs/durées effectivement saisies ou étapes réalisées, sans compter une réalisation complète. |
| Totaux par unité | Sommes des valeurs réelles compatibles dans leur précision historique, incluant les efforts partiels et supplémentaires ; différentes grandeurs présentées séparément. |
| Séries et records | Indicateurs secondaires, calculés selon la section 4. |
| Résultats d'objectifs | Méthode principale propre à chaque objectif, état de couverture et vérifiabilité selon HABILITY-02. |

Exemple : 6/7 et 1/3 donnent 7/10 = 70 %, et non la moyenne des deux pourcentages (59,5 %). Afficher le numérateur et le dénominateur ; arrondir uniquement pour l'affichage. Aucun dénominateur évaluable implique un résultat indisponible, pas 0 % ni 100 %. Une journée de gel ne devient jamais une réussite.

Les catégories, habitudes ou méthodes sélectionnées définissent le périmètre de l'analyse. Les chiffres présentés doivent nommer ce périmètre ; l'agrégation n'attribue pas le même poids à une habitude quotidienne et à une habitude mensuelle, mais à chaque attente évaluable. Les totaux de quantités/durées ne sont pas un score transversal ; ni les tâches, ni la confirmation manuelle d'un objectif, ni les badges n'entrent dans le taux des habitudes.

### 2.2. Fenêtres de temps

| Fenêtre | Proposition de référence pour les résultats définitifs |
|---|---|
| 7, 30, 90 derniers jours | N dates civiles échues consécutives jusqu'à hier inclus ; la journée actuelle figure éventuellement dans une vue provisoire distincte. |
| Semaine civile | Lundi–dimanche ; si en cours, n'évaluer définitivement que les occurrences échues et périodes de quota entièrement closes et contenues. |
| Mois civil | Premier–dernier jour du mois réel, y compris les années bissextiles. |
| Année civile | 1er janvier–31 décembre ; une année en cours reste identifiée comme telle. |

La date civile de référence est explicite et commune à toutes les vues. Ne pas compter aujourd'hui dans le taux définitif seulement quand il est réussi, tout en l'excluant s'il reste incomplet : cela biaise le taux vers le haut. Les réalisations effectivement enregistrées aujourd'hui restent visibles dans les efforts et l'activité, avec un contexte clair lorsqu'une synthèse combine une activité présente et une régularité limitée aux dates closes. Ne pas compter des dates futures comme des échecs.

Les quotas hebdomadaires/mensuels n'entrent dans une fenêtre d'évaluation définitive que si leur période civile est entièrement comprise dans celle-ci et clôturée, sous réserve de HABILITY-01 et de la règle spécifique de liens/fenêtre d'HABILITY-02. Une période civile partiellement recouverte n'est pas proratisée une deuxième fois. Les interruptions internes d'une habitude dans une période entière suivent exclusivement P-05. Un quota mensuel n'est pas artificiellement réparti sur les semaines ; les quotas hebdomadaires chevauchant deux mois peuvent ne figurer dans aucun des deux taux mensuels, mais figurer dans une fenêtre plus large contenant la semaine entière. Expliquer cet effet : les agrégats de fenêtres ne sont pas nécessairement la somme des agrégats de sous-fenêtres.

### 2.3. Couverture, comparaison et limites

| ID | Exigence |
|---|---|
| PRO-S01 | Indiquer les dates réellement couvertes et non uniquement « 7 j » ou « 30 j ». |
| PRO-S02 | Pour les fréquences fixes, afficher occurrences évaluables / occurrences initialement prévues échues ; une attente manquée reste évaluable. |
| PRO-S03 | Pour les quotas, indiquer périodes retenues/exclues/non évaluables, quota configuré, cible civile applicable si différente, quota ajusté, jours admissibles et caractère provisoire ou définitif. |
| PRO-S04 | Afficher la couverture par fréquence/habitude ; ne pas fabriquer un pourcentage global mélangeant des jours, attentes et périodes hétérogènes. |
| PRO-S05 | Signaler les données historiques non reconstructibles et leur effet ; ne pas convertir une inconnue en échec ou réussite. Un résultat calculé sur un sous-ensemble connu est identifié comme tel. |
| PRO-S06 | Comparer des fenêtres de même nature et durée pertinente selon le calendrier, avec mêmes définitions et périmètre. Afficher les écarts en points de pourcentage et la couverture ; si les données ou la composition diffèrent substantiellement, expliquer la limite plutôt que proposer un verdict de tendance certain. Si une fenêtre n'est pas évaluable, pas de variation chiffrée inventée. |
| PRO-S07 | Présenter les réalisations cumulées et efforts dans leur unité historique ; ne pas additionner pages et minutes ou anciens/nouveaux modes incompatibles. Les conversions compatibles sont explicites et exactes dans la précision retenue. |

Les indicateurs par jour de semaine concernent les attentes fixes uniquement ; elles sont descriptives, avec effectifs évaluables, jamais « mauvais jour » de l'utilisateur. Pour une fréquence flexible, les manques n'ont aucune date quotidienne arbitraire. Les journées « parfaites » et le record transversal de série ne sont pas des indicateurs d'importance première : retirer le premier du résumé par défaut et éviter de comparer un record en jours à un autre en semaines ou en occurrences différentes sans explication. Les corrélations entre habitudes restent reportées ; ne pas en déduire de causalité ou donner un conseil personnalisé automatiquement à partir d'un historique faible.

## 3. Calendrier et détail des réalisations — PR04

Le calendrier individuel conserve la date, la configuration historique et le statut d'une réalisation. Le calendrier agrégé éventuel distingue les attentes fixes du jour de l'activité réelle et des quotas par période. Une absence d'obligation n'est pas une absence d'effort.

| Situation | Règle de présentation |
|---|---|
| Attente complète | Réalisation complète, comptée seulement si admissible dans le taux. |
| Réalisation partielle | Valeur/cible ou étapes, sans réussite complète. Pour une attente fixe échue incomplète, elle reste une attente non tenue dans le taux. |
| Attente manquée | Attente fixe évaluable et échue, non complétée ; pas d'échec avant clôture. |
| Gel de série | Marque de protection superposée à une attente non tenue, jamais transformation en réussite. |
| Pause / jour volontairement passé / jour libre | États distincts, aucun échec de régularité ; une pratique volontaire peut être visible comme bonus. |
| Bonus | Effort hors rythme ou au-delà du quota, séparé des réussites créditées. |
| Date future / période ouverte | État neutre ou avancement provisoire, sans verdict définitif. |
| Donnée historique inconnue | Indisponibilité explicite ; ne pas la colorer comme une journée ratée. |
| Quota insuffisant | Présenter le déficit à la clôture de la période, pas une case quotidienne d'échec inventée. |

Une date peut comporter plusieurs dimensions compatibles, par exemple « pause + pratique volontaire complète » ou « partiel + gel de série ». La représentation doit être compréhensible par une légende, une forme ou un libellé, pas uniquement par couleur. Le détail d'une date offre une consultation et, lorsque permis, une correction explicite conforme à Habitudes/Aujourd'hui. Les tâches et résultats d'objectifs ne sont pas fusionnés dans la heatmap des habitudes.

## 4. Séries et gels — PR05/06, précision de P-06

### 4.1. Séries

Une série est un nombre d'occurrences attendues réussies successives, avec les éventuelles attentes non tenues protégées par gel. Une série protégée ne prétend pas être une suite de jours civils sans interruption. Pour les fréquences quotidiennes, le libellé peut être « jours réalisés » ; pour les rythmes non quotidiens, utiliser « fois » ou « occurrences ». Un changement de fréquence compatible ne réécrit pas les périodes historiques ; ne pas afficher « jours d'affilée » lorsque les occurrences ne sont pas quotidiennes ou lorsque des gels ont protégé la série.

| Compteur | Règle |
|---|---|
| Série actuelle S | Nombre de réussites créditées depuis la dernière rupture non protégée. Une attente protégée maintient S sans l'augmenter. |
| Meilleure série B | Maximum historique de S, calculé avec toutes les données admissibles de la règle applicable. |
| Réserve G | Nombre de gels disponibles, de 0 à 2. |
| Compteur d'acquisition E | Réussites réellement successives depuis le dernier cycle de sept ou la dernière attente non tenue ; distinct de S même si un gel a protégé S. |

Une pause, journée volontairement passée, journée libre ou période non évaluable n'accroît ni S ni E, ne provoque pas de rupture et ne consomme pas de gel. Une réalisation bonus n'accroît pas ces compteurs mais reste une réalisation réelle dans le cumul approprié. Une réussite de fréquence fixe aujourd'hui peut être affichée comme progression provisoire ; le jour ouvert incomplet ne rompt jamais la série ni ne consomme un gel. Le traitement définitif suit la clôture du jour, pour que le même moteur puisse distinguer les résultats acquis et provisoires ; cette précision de présentation doit être testée face à l'expérience de validation rapide.

### 4.2. Acquisition et consommation — règle opérationnelle proposée

Pour chaque occurrence évaluable traitée dans l'ordre métier :

| Événement | Série S | Acquisition E / réserve G |
|---|---|---|
| Réussite créditée | S + 1 ; actualiser B si nécessaire | E + 1 ; au septième succès réel successif, G + 1 plafonné à 2 et E repart à 0. |
| Attente non tenue, G > 0 | S inchangée ; attente protégée | G − 1 ; E repart à 0, même si la série est sauvée. |
| Attente non tenue, G = 0 | S repart à 0, B préservée | E repart à 0. |
| Événement non évaluable ou bonus | Inchangée | Inchangés. |

La réserve maximale est deux gels par habitude. Un gel obtenu lorsque la réserve est pleine n'est pas mis en attente pour plus tard. Un manque protégé reste un manque dans la régularité. Aucun gel acheté, partagé, activé manuellement pour fabriquer un succès ou consommé sur un jour libre. Une attribution/consommation doit être explicable, déterministe et reproductible à partir des règles et données historiques disponibles.

Exemple : six réussites, une attente non tenue protégée par un gel, puis une réussite. La série peut atteindre sept, mais le compteur d'acquisition vaut un : le gel n'est pas obtenu au seul motif que la série protégée atteint un multiple de sept.

### 4.3. Quotas hebdomadaires et mensuels

La période ouverte affiche son avancement et son quota ajusté provisoire ; elle n'attribue pas de gel définitif, ne le consomme pas et ne valide pas définitivement les badges dépendants de la série de quota. À la clôture, appliquer P-05 de HABILITY-01, sans second calcul :

- Q = quota configuré ; Jt = jours civils ; Qp = min(Q, Jt), quota initial applicable après le plafond civil S01 ; Jd = jours admissibles ; R = journées admissibles entièrement réalisées, distinctes.
- Si R ≥ Qp, Qa = Qp ; sinon Qa = arrondi au plus proche de Qp × Jd / Jt (demis vers le haut). Réutiliser les résultats de HABILITY-01 ; ne pas reproratiser la cible.
- Si Qa = 0, aucune occurrence évaluable, aucun effet sur S, E ou G ; garder les efforts dans l'historique.
- Sinon, traiter les min(Qa, R) réussites créditées et Qa − min(Qa, R) attentes non tenues. Les réalisations extras ou non admissibles restent visibles, mais n'entrent pas dans la série.

**Ordre proposé pour le traitement définitif d'une période :** traiter les réussites admissibles dans l'ordre de leurs dates, jusqu'à Qa ; puis traiter les attentes non tenues à la clôture, une par une, sans inventer de date de manque quotidienne. Cela implique qu'un gel gagné grâce aux réussites de cette même période peut protéger l'une de ses attentes non tenues ; le compteur d'acquisition repart à zéro après le manque. Un déficit de trois attentes avec deux gels consomme au plus deux gels ; la troisième attente rompt la série. Chaque opération est liée à la période et non à un jour libre imaginaire. Cet ordre rend explicite le compromis retenu et doit être vérifié auprès de l'utilisateur et sur les historiques avant implémentation.

| Cas à la clôture | Effet attendu |
|---|---|
| Qa = 3, R = 3 | Trois réussites, aucun manque. |
| Qa = 3, R = 2 | Deux réussites, puis un manque ; un gel si disponible. |
| Qa = 3, R = 5 | Trois réussites créditées, deux bonus, aucun manque. |
| Qa = 2 suite à pause, R = 2 | Deux réussites, aucun manque. |
| Qa = 0, R = 1 | Période non évaluable ; effort conservé, série et gels inchangés. |

Un quota atteint en cours de période ne clôture pas prématurément son évaluation. En cas de modification incompatible immédiate d'une fréquence en milieu de quota, ne pas fabriquer un ordre ou une demi-période de série : ce cas demeure à spécifier dans HABILITY-01 ; par défaut privilégier l'effet à la prochaine période. Une réactivation ne doit pas inventer de manques pendant l'archivage. Les phases historiques inconnues peuvent rendre une série ou sa réserve non reconstructible ; signaler la limite plutôt que supposer un gel ou une rupture.

### 4.4. Historique et corrections des séries

Calculer avec le contexte chronologique complet nécessaire, et non en repartant d'une fenêtre de graphique avec une réserve vide. Une correction rétrospective explicite peut modifier les réussites, la série, la réserve et les attributions/consommations ultérieures ; présenter son effet et recalculer de manière cohérente. Une modification prospective de cible ne doit pas modifier le passé. Une ancienne règle de série différente ne doit pas être silencieusement appliquée à un ancien badge : voir la migration § 8.

Pour un record limité à une année ou une autre fenêtre, distinguer le record historique global d'un record dans la fenêtre. Rejouer le contexte antérieur des gels et de la série lorsque nécessaire ; annoncer explicitement si un record affiché représente une série se poursuivant au-delà de la frontière, ou seulement les réalisations créditées dans la fenêtre. Ne pas afficher un record « de l'année » provenant d'une période extérieure non identifiée.

## 5. Badges et réussites — PR07/08

### 5.1. Catalogue recommandé

Le catalogue actuel contient 17 types : huit seuils de séries (3, 7, 14, 30, 60, 100, 180, 365), sept seuils de cumul (1, 10, 50, 100, 250, 500, 1 000), et deux badges spéciaux Reprise et Trio. Conserver les seuils existants des familles retenues pour éviter une modification arbitraire des paliers ; ne pas multiplier les notifications ni transformer le catalogue verrouillé en objectif obligatoire.

| Famille | Condition fonctionnelle |
|---|---|
| Série | Atteindre le seuil de la série validée, avec libellé d'occurrences adéquat et protection par gel transparente. Pour un quota, acquisition définitive seulement après clôture. |
| Cumul | Atteindre le seuil de journées distinctes entièrement réalisées pour l'habitude, y compris les bonus complets ; pas de partiel, note seule ou double comptage. Ce cumul réel n'est pas la régularité. |
| Reprise | Reconnaître un retour effectivement réalisé après une interruption d'attentes non tenues ; conserver provisoirement le seuil existant de trois manques mais vérifier le déclencheur. Proposition : la prochaine réalisation complète admissible après ces manques, sans qualifier une pause planifiée de manque. Pas de barre de progression vers une interruption. |
| Trio | Retirer des nouvelles acquisitions à compter de l'activation de la nouvelle règle ; préserver les anciennes récompenses légitimes comme historiques, selon la politique de confidentialité et suppression. |

Le cumul pourrait être récompensé lors d'un enregistrement complet même quand une période de quota reste ouverte, car l'effort réel est enregistré ; ce badge doit être clairement distinct d'un badge de série ou de quota évalué. Préserver la possibilité de corriger la réalisation. Les notifications de badges sont discrètes, regroupées si plusieurs seuils sont atteints, sans annoncer des acquisitions en double lors d'un rechargement ou d'une restauration. Aucune récompense spécifique aux tâches, aucun classement entre utilisateurs ni incitation à créer plus d'habitudes.

### 5.2. Identité et historique

Un badge d'habitude correspond à un type et une habitude source ; un même type peut donc être acquis pour plusieurs habitudes distinctes. Chaque acquisition doit être explicable par sa règle (version ou règle historique identifiable), sa date de constat/acquisition, sa provenance et, si disponible, le seuil/date métier qui la justifie. Un ancien horodatage d'acquisition n'est pas nécessairement la date de l'effort, notamment après rattrapage ; ne pas inventer la seconde. Une représentation globale par type est possible mais ne doit pas confondre « types obtenus » et « acquisitions » ; conserver un accès aux acquisitions individuelles. Le modèle de données actuel n'ayant pas toutes ces informations, la migration devra préserver ce qui est réellement connu.

### 5.3. Conservation, correction, suppression

| Cas | Comportement recommandé |
|---|---|
| Archivage ou changement prospectif de l'habitude | Garder les acquisitions légitimes et leur règle historique, sans faire dépendre leur validité du compteur actuel. |
| Série interrompue ultérieurement | Badge obtenu correctement en son temps reste acquis. |
| Correction explicite démontrant que le seuil n'avait pas été atteint | Réexaminer selon la règle historique ; proposition : distinguer acquisition historique corrigée d'une réussite encore valide, retirer la récompense invalidée des compteurs d'acquisitions valides, sans supprimer arbitrairement une acquisition correcte selon son ancienne règle. Une nouvelle acquisition réellement justifiée ne doit pas créer de doublon actif. |
| Preuves anciennes incomplètes | Conserver l'acquisition connue et l'identifier comme historique/non vérifiable si nécessaire ; ne pas inventer de justification ni la présenter comme une preuve actuelle certaine. |
| Suppression définitive de l'habitude | Effacer de la base active les badges propres à cette habitude, leurs références et traces dérivées identifiantes, conformément à P-04 ; recalculer les compteurs et bilans. Ne pas conserver des logs effacés comme preuve cachée. |
| Badge global ou historique Trio après suppression | Conserver uniquement si la récompense reste indépendante et présentable sans utiliser les données effacées ; sinon retirer le badge/la trace publique dépendante. Si l'ancien modèle ne permet pas de déterminer la dépendance, prévoir un traitement contrôlé privilégiant la protection des données, sans inventer des sources. |
| Passage d'une habitude au privé | Aucune acquisition, agrégat, notification ou historique public ne doit permettre d'identifier la source devenue privée ni ses données. Appliquer A-OBJ-04 et la future politique Confidentialité ; retirer ou isoler les traces avant confirmation du changement. |

La distinction entre acquisition historique corrigée, non vérifiable et valide doit rester simple et non punitive. Les récompenses antérieures à un changement de politique ne sont pas invalidées au seul motif que les nouveaux seuils, règles de quota ou gels diffèrent. Archiver une habitude est proposé comme alternative non destructive. Une sauvegarde déjà exportée peut contenir des données ensuite effacées ; ne pas promettre l'effacement de copies. La politique exacte des récompenses globales sans provenance fiable reste à éprouver sur les migrations réelles et en Confidentialité.

## 6. Historique unifié — PR10

| ID | Exigence |
|---|---|
| PRO-A01 | Consulter une activité chronologique par date métier, avec filtres pertinents (habitudes, objectifs, réussites, tâches terminées si présentées). |
| PRO-A02 | Afficher les réalisations complètes, partielles, bonus et notes sans qualifier une note seule de réussite. Distinguer la date de pratique de l'instant d'enregistrement lorsque connu. |
| PRO-A03 | Présenter les événements d'objectifs pertinents (relevés, changements, bilans et clôtures) selon leur règle ; ne pas dupliquer une contribution d'habitude comme deuxième réalisation indépendante. |
| PRO-A04 | Présenter les acquisitions de badges avec leur contexte historique et leur état de vérifiabilité ; les corrections ne doivent pas générer artificiellement une nouvelle réalisation. |
| PRO-A05 | Si les tâches figurent dans la vue unifiée, montrer uniquement leurs réalisations valides dans une section ou un filtre distinct ; conserver l'accès à Toutes les tâches. Une tâche rouverte quitte l'historique des tâches terminées, conformément à HABILITY-03. Aucun score ou récompense de tâches. |
| PRO-A06 | Filtrer avant pagination/découpe ; permettre de retrouver un événement ancien, sans fixer un plafond qui le rendrait introuvable. Les anciennes dates sans heure n'en reçoivent pas une inventée. |
| PRO-A07 | Les habitudes archivées restent consultables pour leur historique pertinent ; les éléments supprimés ou devenus privés sont traités selon les règles d'effacement et de confidentialité. |

Le fil unifié est une vue des données des modules, pas un nouveau journal autonome obligatoire pour tous les gestes de l'utilisateur. Si une source manque, ne pas fabriquer un événement historique. La technique de pagination, de dérivation ou de stockage sera examinée en conception.

## 7. Bilans et analyses secondaires — PR09/11

| Bilan | Contenu minimal recommandé |
|---|---|
| Hebdomadaire | Période, régularité évaluable, réalisations et bonus, quotas hebdomadaires admissibles, évolution comparable et piste d'attention non culpabilisante si les données le permettent. |
| Mensuel | Évolution et couverture des habitudes, quotas mensuels évaluables, efforts par unité compatible, résultats ou jalons d'objectifs pertinents. |
| Annuel | Rétrospective des habitudes actives ou archivées pendant l'année, réalisations, résultats d'objectifs et récompenses historiques justifiables ; records clairement bornés et totaux par unité compatible. |

Les bilans consomment les mêmes résultats que la synthèse, avec leurs fenêtres spécifiques. Conserver l'accès aux anciennes années même si les habitudes de ces années sont maintenant archivées. Une année avec des attentes mais aucune réussite peut comporter des données : distinguer zéro réalisation de l'absence de données. Une année ou un mois en cours est identifié comme tel. Les éléments d'objectifs indépendants sont présentés selon leur méthode, jamais additionnés dans un score. Ne pas générer de comparaison obligatoire en cas d'échantillon insuffisant, ni de classement de l'utilisateur selon des journées parfaites.

Les bilans sont consultables depuis Progression ; une invitation discrète peut être proposée au moment pertinent, sans surcharger Aujourd'hui. Les rapports automatiques contenant des données privées ou divulguant une habitude devenue privée sont interdits. Les corrélations avancées restent hors du périmètre actuel ; un éventuel retour exige un besoin utilisateur et une analyse de fiabilité, sans prétention causale.

## 8. Fiabilité, sauvegardes et migration — PR12

| ID | Garantie |
|---|---|
| PRO-F01 | Mêmes données, configuration historique, date de référence et périmètre : mêmes verdicts dans Aujourd'hui, détails, Objectifs, Progression, badges et bilans. Un filtre différent peut produire un agrégat différent, avec périmètre explicite. |
| PRO-F02 | Rejouer les séries/gels avec le contexte historique nécessaire ; aucune double attribution au rechargement, lors de taps répétés, corrections ou import répété. |
| PRO-F03 | Préserver modes, unités, cibles, fréquences, périodes d'activité historiques et données brutes ; les anciennes données incomplètes sont signalées et non inventées. |
| PRO-F04 | Sauvegarde vérifiée avant migration destructive ; comparer résultats et historiques avant/après selon les changements de règles, préserver les originaux jusqu'à validation, reprise et contrôle des comptes et références. |
| PRO-F05 | Une migration d'anciennes règles vers PR06/07/08 doit annoncer les écarts possibles de séries/gels et distinguer les badges historiques des nouveaux calculs. Aucun retrait silencieux de récompense valide au seul motif d'une version de règle nouvelle. |
| PRO-F06 | Export/restauration cohérents des données et des acquisitions nécessaires ; traitement contrôlé des badges orphelins ou données supprimées déjà présentes dans d'anciennes sauvegardes. Pas de réintroduction silencieuse dans une opération présentée comme une autre action ; la restauration explicite d'une ancienne copie peut retrouver son contenu, selon confirmation et politique de restauration. |
| PRO-F07 | Aucune donnée du coffre privé ou d'une source devenue privée ne fuit dans les compteurs publics, historiques, récompenses, notifications ou exports publics. |
| PRO-F08 | Calcul hors ligne comme le projet actuel ; optimiser les agrégations et scans partagés, calculer les détails à la demande, rendre les états d'attente visibles, tester les grands historiques avant validation technique. |

Ne pas choisir prématurément entre données dérivées, journal d'événements et matérialisation. Les garanties d'explication, correction, idempotence et préservation guident la conception. La nouvelle règle de quota doit remplacer l'ancien comportement dans un moteur commun, pas seulement dans un graphique. Le passage de l'ancien système doit faire l'objet d'une stratégie de compatibilité, notamment pour les gels acquis avant transition, les acquisitions sans preuve historique et les sources archivées. Le choix précis de la date d'effet du nouveau moteur, ainsi que le traitement des séries/réserves existantes, doit être arrêté avec un aperçu sur données réelles ; aucune remise à zéro automatique n'est autorisée par cette spécification.

## 9. Constats de l'audit du code existant

| ID | Constat issu du code | Traitement requis |
|---|---|---|
| TECH-PR01 | `StatsScreen.tsx` appelle `useActiveHabits` ; le bilan annuel vise également les habitudes archivées. | Inclure l'historique pertinent des archivées dans les statistiques. |
| TECH-PR02 | `expectedDays` (`streaks.ts`) neutralise certains manques dans une période interrompue et rattache des manques à des dates. | Appliquer P-05 et juger les déficits de quota à la clôture, sans manque quotidien arbitraire. |
| TECH-PR03 | `completionRates`/`globalTrend` (`stats.ts`) parcourent la date de référence ; `yearRecap.ts` exclut certaines attentes du jour non complétées. | Uniformiser les fenêtres closes et les résultats provisoires. |
| TECH-PR04 | `useBadges.ts` ajoute les acquisitions avec type, source éventuelle et date ; `deleteHabit` dans `useHabits.ts` conserve volontairement logs et badges orphelins. | Réconcilier acquisition/correction/idempotence, effacement P-04 et preuves historiques. |
| TECH-PR05 | `badges.ts` possède des seuils et libellés de série exprimés en jours ; `streakUnit` distingue certains rythmes. | Unifier le vocabulaire et les unités des séries sur tous les écrans. |
| TECH-PR06 | `yearRecap.ts` additionne des valeurs de logs avec l'unité du mode courant. | Préserver les unités historiques et ne pas sommer des grandeurs incompatibles. |
| TECH-PR07 | `yearRecap.ts` restreint les logs à l'année avant `scanStreaks`. | Vérifier le contexte historique des séries et réserves avant la fenêtre, et définir le record borné. |

Les fichiers `activity.ts`, `weeklyRecap.ts`, `heatmap.ts`, `BadgesScreen.tsx` et `docs/streak-badges-spec.md` sont également concernés par l'harmonisation. Ces constats relèvent de la lecture du code, pas de nouveaux tests exécutés. Le format des données, le traitement transactionnel et la migration restent à concevoir.

## 10. Scénarios d'acceptation — à exécuter ultérieurement

| ID | Scénario | Résultat attendu |
|---|---|---|
| AT-PR-01 | Ouvrir Progression depuis la navigation principale | Synthèse et accès aux anciennes Stats, Réussites, Activité et bilans. |
| AT-PR-02 | Deux habitudes avec 6/7 et 1/3 sur la même fenêtre | Agrégat 7/10 = 70 %, pas moyenne simple. |
| AT-PR-03 | Dix attentes, aucune réalisée | Régularité 0 %, distincte de l'absence de données. |
| AT-PR-04 | Aucune attente évaluable | Aucun pourcentage de réussite inventé. |
| AT-PR-05 | Habitude archivée après plusieurs mois actifs | Historique de ses périodes pertinentes inclus. |
| AT-PR-06 | Réalisation 15/20 pages et note sans réalisation | Effort partiel visible ; note seule non comptée comme réussite. |
| AT-PR-07 | Quota hebdomadaire 3, deux jours de pause et 2 réussites admissibles | 2/2 à la clôture selon P-05, pas ancienne neutralisation de semaine. |
| AT-PR-08 | Quota 3, une seule journée admissible réalisée | Qa=0 ; aucune attente évaluable, effort conservé. |
| AT-PR-09 | Quota 3, cinq journées admissibles réussies | 3/3 et 2 bonus ; cumul réel de 5 journées complètes. |
| AT-PR-10 | Fenêtre de 7 jours recouvrant deux semaines civiles partielles | Quotas hebdomadaires tronqués exclus du taux définitif, couverture expliquée. |
| AT-PR-11 | Quota mensuel dans un graphique hebdomadaire | Aucun déficit mensuel attribué artificiellement à une semaine ou un jour. |
| AT-PR-12 | Aujourd'hui incomplet puis réussi | Résumé provisoire actualisé ; taux définitif limité aux jours clos, sans biais de sélection de réussite. |
| AT-PR-13 | Comparaison avec fenêtre antérieure sans attentes évaluables | Écart indisponible et raison explicite. |
| AT-PR-14 | Deux périodes avec couverture différente ou nouvelles habitudes | Comparaison qualifiée, pas de conclusion certaine fondée seulement sur le pourcentage. |
| AT-PR-15 | Données historiques inconnues sur une partie de la période | Identifier la limite ; calcul partiel clairement qualifié si possible. |
| AT-PR-16 | Calendrier avec complet, partiel, manqué, pause, passé, libre, futur et inconnu | États distinguables sans dépendre uniquement de la couleur. |
| AT-PR-17 | Gel sur attente manquée ou partielle | Marque de protection sans coloration de réussite complète. |
| AT-PR-18 | Pratique complète en pause | Effort/bonus visible ; taux, série et réserve inchangés. |
| AT-PR-19 | Sept occurrences fixes réellement successives closes | Un gel gagné, série sept, acquisition repart à zéro. |
| AT-PR-20 | Sept réussites supplémentaires avec réserve déjà pleine | Réserve reste deux, aucun gel en attente. |
| AT-PR-21 | Six réussites, manque protégé, nouvelle réussite | Série protégée peut valoir sept ; compteur d'acquisition un, pas de nouveau gel artificiel. |
| AT-PR-22 | Manque évaluable sans réserve | Série actuelle rompue, meilleure série conservée. |
| AT-PR-23 | Jour libre, pause ou jour volontairement passé entre deux réussites | Pas de manque ni consommation, aucune occurrence ajoutée. |
| AT-PR-24 | Quota en cours avec réalisations et cible provisoire | Avancement visible ; aucune consommation ni attribution définitive de gel ou badge de série du quota. |
| AT-PR-25 | Quota clos 2/3 avec un gel disponible | Deux réussites puis un manque protégé ; régularité 2/3, acquisition remise à zéro. |
| AT-PR-26 | Acquisition E=6 avant quota clos 2/3 et réserve vide | Première réussite atteint 7 et procure un gel, puis second succès ; le manque de clôture peut utiliser le gel obtenu, selon l'ordre proposé ; E=0. |
| AT-PR-27 | Quota clos avec trois manques et deux gels | Deux protections au maximum, troisième manque non protégé ; pas de date d'échec quotidienne inventée. |
| AT-PR-28 | Quota non évaluable avec réserve disponible | Réserve et série inchangées. |
| AT-PR-29 | Habitude tous les trois jours, série cinq | Cinq occurrences, pas de promesse « cinq jours d'affilée ». |
| AT-PR-30 | Fenêtre d'analyse débutant après l'acquisition de gels | Contexte historique rejoué ; pas de réserve artificiellement vide. |
| AT-PR-31 | Correction passée d'une réussite précédemment attribuée | Recalcul cohérent série, réserve, régularité et preuve de badge selon règles historiques. |
| AT-PR-32 | Ancien historique avec unité pages puis minutes | Totaux séparés, aucune addition incohérente. |
| AT-PR-33 | Quantité 15/20 puis bonus complet un jour distinct | Efforts réels cumulés, badge cumul crédité seulement pour journée complète. |
| AT-PR-34 | Même type de badge gagné pour deux habitudes | Deux acquisitions distinctes ; une vue groupée indique qu'elle compte des types, pas des acquisitions. |
| AT-PR-35 | Trois nouvelles habitudes créées après activation de PR07 | Aucun nouveau badge Trio. |
| AT-PR-36 | Badge Trio acquis selon ancienne règle | Identifié comme historique selon politique ; pas de suppression au seul motif de son retrait du catalogue actif. |
| AT-PR-37 | Trois attentes non tenues puis réalisation complète | Badge Reprise selon déclencheur historique/proposé vérifié ; aucune récompense si seules des pauses légitimes ont eu lieu. |
| AT-PR-38 | Rupture d'une série après un badge correctement acquis | Badge historique conservé. |
| AT-PR-39 | Correction démontrant une acquisition erronée | Réexamen sous règle historique ; état de correction distinct, pas de comptage comme réussite valide. |
| AT-PR-40 | Supprimer définitivement une habitude avec badges et historique | Données propres et badges dépendants effacés de la base active, compteurs recalculés ; autres sources préservées. |
| AT-PR-41 | Badge global sans provenance fiable et suppression d'une habitude | Traitement contrôlé de la dépendance, aucune preuve inventée ni donnée effacée conservée pour la justifier. |
| AT-PR-42 | Tâche terminée, rouverte ; contribution d'habitude à objectif | Historique valable sans double réalisation ; aucun taux ni badge de tâches. |
| AT-PR-43 | Ancien événement sans heure et filtre badges sur historique long | Pas d'heure inventée ; filtre effectué avant pagination. |
| AT-PR-44 | Bilan annuel avec série et gels commencés l'année précédente | Contexte historique correct, record borné et libellé explicite. |
| AT-PR-45 | Année contenant seulement des échecs connus, autre année sans données | Séparer bilan à zéro réalisation de bilan indisponible. |
| AT-PR-46 | Même configuration dans Aujourd'hui, objectif de régularité, statistiques et bilan | Résultats cohérents pour fenêtres admissibles identiques ; périmètres différents signalés. |
| AT-PR-47 | Migration des anciennes règles avec badges historiques acquis | Sauvegarde, différences expliquées, conservation des acquisitions légitimes ; aucune remise à zéro automatique. |
| AT-PR-48 | Réimporter ou recharger après une acquisition | Aucune acquisition logique en double ni notification répétée. |
| AT-PR-49 | Habitude devenue privée après acquisition publique | Aucune fuite via statistiques, badge, activité ou bilan ; traitement avant confirmation. |
| AT-PR-50 | Historique important, computation hors ligne et écran étroit | Rendu utilisable, chargement explicite, résultats cohérents ; performances mesurées avant validation. |
| AT-PR-51 | Objectif quantitatif et tâche terminée dans une période d'habitudes | Résultats propres consultables, aucun score transversal artificiel. |
| AT-PR-52 | Changer cible/fréquence prospectivement, puis consulter le passé | Règles historiques intactes ; cas de fréquence immédiate en quota traité séparément sans inventer de verdict. |
| AT-PR-53 | Quota configuré à 31, février de 28 jours, 28 réussites ; puis cas avec une pause et 27 réussites | Respectivement 28/28 et 27/27 selon HABILITY-01, aucun manque ou gel artificiel, quota configuré conservé. |

Ces 52 scénarios décrivent des résultats attendus, pas des tests exécutés. Les cas exigeant une règle encore en revue (ordre des gels, migration, reprise et preuve globale) devront être finalisés avant leur automatisation.

## 11. Précisions et dépendances avant v1.0

| Référence | Sujet | Proposition / dépendance |
|---|---|---|
| PP-01 | Fenêtres et journée ouverte | Résultats définitifs fondés sur jours clos et périodes de quota entières closes ; activité du jour provisoire présentée séparément. Vérifier la compréhension des libellés et la cohérence avec Aujourd'hui/Objectifs. |
| PP-02 | Gels et séries historiques | PR06 retient sept réussites réelles successives, réserve deux, acquérir séparément et traiter le quota à la clôture. Vérifier l'ordre proposé réussites puis déficits (y compris gel gagné dans la même période), le contexte antérieur et la transition de règle ; P-06 ne sera techniquement clos qu'après ces tests. |
| PP-03 | Badge Reprise et corrections | Conserver le badge de reprise, proposer un déclenchement après trois manques effectivement suivis d'une réussite admissible ; confirmer la sémantique des acquisitions corrigées/non vérifiables et leur présentation sans culpabilisation. |
| PP-04 | Badges globaux, effacement et vie privée | Définir le traitement des sources historiques inconnues et des données devenues privées avec Confidentialité ; retirer les récompenses identifiantes/dépendantes effacées sans preuve cachée. |
| PP-05 | Migration et compatibilité intermodules | Aligner les règles de HABILITY-01 (P-05/P-06), HABILITY-02 (résultats, défis), HABILITY-04 et `streak-badges-spec.md` lors d'une révision coordonnée ; sauvegarde, dates d'effet et cas de changements de fréquence à vérifier. |

Les douze orientations sont approuvées ; les points ci-dessus documentent des précisions de mise en œuvre et des dépendances, non de nouveaux votes sur les principes validés. Le prochain audit porte sur Confidentialité, en particulier l'isolation du coffre, les associations, les agrégats, les sauvegardes et la transition public → privé. Aucun code ni ancienne spécification de référence n'a été modifié dans cette phase.
