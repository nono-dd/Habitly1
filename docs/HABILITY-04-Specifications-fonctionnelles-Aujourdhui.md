# Hability — Module 04 : Aujourd'hui

**Version :** 0.2 — décisions A01 à A12 et accès privé par le menu personnel approuvés ; précisions opérationnelles à relire  
**Date :** 26 décembre 2026  
**Périmètre :** organisation fonctionnelle, navigation et parcours d'action ; pas de maquette définitive ni de refonte du code.  
**Dépendances :** [Habitudes v0.2](HABILITY-01-Specifications-fonctionnelles-Habitudes.md), [Objectifs v0.2](HABILITY-02-Specifications-fonctionnelles-Objectifs.md), [Tâches ponctuelles v0.1](HABILITY-03-Specifications-fonctionnelles-Taches-ponctuelles.md), [Progression v0.1](HABILITY-05-Specifications-fonctionnelles-Progression.md), [Confidentialité v0.2](HABILITY-06-Specifications-fonctionnelles-Confidentialite.md).

## 0. Vision et décisions

Aujourd'hui est l'espace d'action quotidien de Hability. Il doit permettre de savoir ce qui est attendu, de réaliser les actions en quelques gestes et de comprendre à quels objectifs elles contribuent. Il n'est ni un tableau de bord statistique complet, ni un espace de gestion exhaustive, ni un agenda de projets.

| ID | Décision approuvée | Sections |
|---|---|---|
| A01 | Faire d'Aujourd'hui un espace orienté vers l'action. | 1, 2 |
| A02 | Séparer les habitudes, tâches et objectifs. | 2–5 |
| A03 | Conserver des compteurs indépendants, sans score quotidien global. | 2, 3, 4 |
| A04 | Utiliser la vue compacte des habitudes par défaut. | 3 |
| A05 | Conserver l'accès aux jours précédents et les corrections explicites. | 6 |
| A06 | Déplacer archives, réorganisation et gestion vers un écran secondaire. | 3, 7 |
| A07 | Intégrer directement les tâches dans Aujourd'hui. | 4 |
| A08 | Limiter l'aperçu des objectifs à ceux mis en avant par l'utilisateur. | 5 |
| A09 | Regrouper Stats, Réussites, Activité et bilans dans Progression. | 7 |
| A10 | Création commune et raccourcis contextuels. | 7 |
| A11 | Adapter la présentation à la taille de l'écran sans changer les règles métier. | 8 |
| A12 | Préserver les rappels utiles, les performances, l'accessibilité et la fiabilité. | 1, 9 |

Les douze décisions sont approuvées. Les détails opérationnels ci-dessous précisent cette orientation ; ils restent à relire, particulièrement les règles de compteur quotidien et de contexte historique. Les identifiants A01–A12 sont propres à ce module et ne désignent pas les arbitrages A-OBJ du module Objectifs.

## 1. Accueil, contexte et hiérarchie

| ID | Exigence | Critère d'acceptation |
|---|---|---|
| DAY-C01 | Aujourd'hui est l'entrée quotidienne par défaut. | Au lancement ordinaire, la date civile actuelle et les actions pertinentes sont accessibles sans ouvrir de tableau de bord analytique. |
| DAY-C02 | Afficher la date de référence de manière explicite. | Le jour consulté est identifiable ; une éventuelle salutation personnalisée reste courte. |
| DAY-C03 | Placer les actions avant les informations rétrospectives. | Les habitudes à réaliser et l'accès aux tâches sont accessibles sans parcourir les séries, défis ou bilans. |
| DAY-C04 | Gérer les états vides par section. | Sans habitude, l'utilisateur peut créer une habitude et accéder aux tâches/objectifs ; sans tâche ou objectif mis en avant, aucun bloc volumineux ne monopolise l'écran. |
| DAY-C05 | N'afficher les messages d'attention que lorsqu'ils sont utiles. | Rappel de sauvegarde si nécessaire, erreur d'écriture/lecture ou rappel de correction pertinent ; pas de répétition décorative ni de message culpabilisant. |
| DAY-C06 | Préserver le retour de veille et le changement de jour. | L'en-tête et les nouvelles actions reflètent la date civile réelle, conformément au module Habitudes. |

Le lancement ordinaire Aujourd'hui ne doit pas casser un retour explicite vers un écran de détail, un lien interne ou un formulaire en cours. Les états vides sont indépendants : aucun message « Tout est fait » ne doit suggérer que toutes les actions sont terminées si une section comporte encore des actions ouvertes.

## 2. Structure fonctionnelle et compteurs

Organisation cible : en-tête et résumé du jour ; section Habitudes ; section Tâches accessible directement ; aperçu des objectifs sélectionnés si pertinent. Les actions de gestion et l'accès à l'historique restent disponibles mais secondaires.

| Indicateur | Signification | Exclusions |
|---|---|---|
| Habitudes du jour | Réalisations complètes parmi les occurrences fixes effectivement attendues ce jour. | Pauses, jours libres/passés, bonus hors rythme, quotas flexibles présentés séparément, tâches. |
| Quotas en cours | Progression de chaque quota hebdomadaire/mensuel et cible ajustée provisoire tant que la période reste ouverte. | Ne pas inventer une obligation quotidienne ni un échec avant clôture. |
| Tâches à faire | Tâches ouvertes datées d'aujourd'hui ou d'un jour antérieur. | Tâches futures, sans date et terminées. |
| Tâches terminées aujourd'hui | Nombre de tâches valides dont la réalisation effective est datée d'aujourd'hui. | Tâches rouvertes, supprimées, terminées un autre jour. |
| Objectifs mis en avant | Résultat propre à chaque méthode, avec unité et éventuellement cible/date. | Aucun cumul de pourcentages entre objectifs ou avec les habitudes. |

**Précision importante :** un quota flexible est une attente à l'échelle de sa période, pas une occurrence quotidienne obligatoire. Le résumé quotidien ne doit ni gonfler son dénominateur avec les quotas flexibles, ni traiter leur absence de réalisation du jour comme un échec. Si le quota est déjà atteint, les pratiques supplémentaires restent accessibles comme bonus. Afficher un résumé distinct des quotas lorsque présents. Les règles du module Habitudes restent l'unique source pour l'éligibilité des dates, les réussites, les réalisations partielles, les exclusions et les bonus.

Ne jamais additionner les tâches, les habitudes et les objectifs en un score global. Si aucune occurrence fixe n'est attendue, indiquer « Aucune habitude à jour fixe prévue » ou adapter le libellé selon la présence éventuelle de quotas ; ne pas afficher 0/0 ou un succès de 100 % artificiel. Les filtres visuels ne modifient pas les compteurs globaux ; si le total d'un sous-ensemble est affiché, son périmètre est clairement identifié.

## 3. Habitudes du jour

### 3.1. Vue compacte et groupes

| ID | Exigence |
|---|---|
| DAY-H01 | Présenter les habitudes attendues sous forme compacte, avec nom et action de suivi directement compréhensible. |
| DAY-H02 | Utiliser le moment de la journée comme ordre ou regroupement facultatif ; ne pas confondre matin/soir avec un rappel ni bloquer les réalisations hors du moment choisi. |
| DAY-H03 | Distinguer visuellement À réaliser, En progression et Terminée ; une réalisation partielle reste dans les actions ouvertes. |
| DAY-H04 | Présenter les quotas flexibles avec avancement de période, et non comme obligations du jour. Une période non évaluable reste distincte d'un quota raté. |
| DAY-H05 | Regrouper les habitudes non prévues, en pause ou accessibles en bonus dans une section secondaire clairement identifiée. Permettre une réalisation volontaire selon HABILITY-01. |
| DAY-H06 | Ne pas dupliquer une habitude entre plusieurs groupes. Le moment peut organiser les lignes ouvertes, et l'état partiel apparaît sur la ligne ; les terminées peuvent être regroupées ou masquées réversiblement. |
| DAY-H07 | Fournir un accès explicite à Gérer les habitudes, où résident les archives, réorganisation, configuration et liste complète. |
| DAY-H08 | Garder les filtres de catégorie optionnels et utiles seulement lorsque plusieurs catégories existent ; pouvoir rétablir Toutes. |

Proposition d'organisation simple : afficher les actions ouvertes dans l'ordre de moment configuré, avec l'état partiel sur la ligne, puis un accès aux terminées et aux autres habitudes. Ne pas créer simultanément quatre niveaux de sections par état et quatre groupes horaires pour la même information. Conserver les préférences existantes de placement des habitudes terminées lorsqu'elles restent compatibles avec cette organisation ; ne pas effacer silencieusement une préférence utilisateur.

### 3.2. Actions selon le mode

| Mode | Action depuis Aujourd'hui | Retour visible |
|---|---|---|
| Simple | Valider/dévalider en un geste | État non fait / fait. |
| Quantité | Ouvrir la saisie rapide ou ajouter une valeur selon le parcours validé | Valeur/cible, partiel ou complet, bonus si pertinent. |
| Durée | Saisie manuelle ou contrôle du chronomètre | Durée/cible et état du chrono, sans assimiler un chrono ouvert à une réalisation enregistrée. |
| Routine | Ouvrir ou utiliser les étapes à cocher selon l'espace disponible | Nombre d'étapes complètes, partiel ou complet. |

- **DAY-H09 :** réutiliser les quatre modes et les actions validées dans HABILITY-01 ; ne pas réduire tous les modes à une case identique produisant une réussite automatique.
- **DAY-H10 :** accéder au détail d'une habitude depuis son intitulé ou une action explicite, distincte de sa validation. Les séries, notes et statistiques détaillées sont accessibles sans encombrer la ligne.
- **DAY-H11 :** afficher un chrono ouvert de manière retrouvable, même si l'utilisateur change de section ou si l'habitude quitte le groupe courant, en respectant les limites de confidentialité ; une seule session ouverte, pause comprise. Ne pas lancer un autre chrono par navigation ou double tap.
- **DAY-H12 :** mettre à jour les valeurs, états et compteurs après une saisie ou correction, avec le même moteur métier et une indication d'erreur si l'opération échoue. L'interface ne doit pas maintenir une réussite non enregistrée.

## 4. Tâches ponctuelles

La section Tâches réutilise intégralement les règles de HABILITY-03 ; Aujourd'hui est une vue de ces données et n'en crée pas une seconde copie.

| ID | Exigence |
|---|---|
| DAY-T01 | Fournir une saisie rapide depuis cette section, avec Aujourd'hui comme date proposée, sans passage obligatoire par le menu commun. |
| DAY-T02 | Afficher les tâches ouvertes prévues aujourd'hui et celles À reprendre, en signalant clairement la date prévue des secondes. |
| DAY-T03 | Permettre de terminer, rouvrir, modifier ou reprogrammer sans navigation inutile ; prévenir ou permettre d'annuler une suppression involontaire. |
| DAY-T04 | Afficher ou rendre accessibles les terminées aujourd'hui et la vue secondaire À venir, Sans date, Historique. |
| DAY-T05 | Ne pas auto-reprogrammer ni auto-terminer au changement de jour. Une tâche future ou Sans date n'entre pas dans le compteur ouvert du jour. |
| DAY-T06 | Distinguer le contexte Aujourd'hui du contexte historique ; aucune tâche terminée maintenant n'est affectée silencieusement au jour passé affiché. |

Sur mobile, si la liste d'habitudes est longue, rendre l'accès aux tâches atteignable sans dérouler l'intégralité de cette liste (par exemple via le résumé ouvrant ou rejoignant la section). Ne pas masquer les tâches faute d'habitude active. Cette exigence ne nécessite pas un nouvel onglet de navigation.

Les compteurs recommandés sont deux nombres distincts : « N à faire » et « M terminées aujourd'hui », selon TASK-I01. Une tâche rouverte retire sa réalisation actuelle du compteur et de l'historique valide ; la navigation ne crée pas un historique de coches annulées. Ces choix précisent PT-01/PT-02 de HABILITY-03 et devront être reportés lors de sa prochaine révision coordonnée.

## 5. Objectifs mis en avant — A08

| ID | Exigence |
|---|---|
| DAY-O01 | Permettre à l'utilisateur de sélectionner les objectifs qu'il souhaite voir dans Aujourd'hui, et de les retirer sans supprimer ni clôturer ces objectifs. |
| DAY-O02 | Limiter la synthèse à un petit nombre d'objectifs choisis ; proposition de présentation : au plus deux visibles, avec accès à Objectifs pour les autres. Aucune sélection automatique arbitraire. |
| DAY-O03 | Afficher le résultat principal selon la méthode réelle : mesure, cumul, étapes, régularité ou confirmation manuelle. Respecter les états inconnus et les couvertures provisoires. |
| DAY-O04 | Montrer éventuellement un jalon ou une action utile existante, sans créer de tâche, de jalon ou de validation d'habitude en double. |
| DAY-O05 | Accéder au détail de l'objectif ou à la liste Objectifs ; l'aperçu ne devient pas un formulaire de gestion complet. |
| DAY-O06 | Retirer automatiquement de la vue quotidienne un objectif supprimé ou clôturé/arrêté ; lors d'une réouverture, ne pas réactiver silencieusement une mise en avant retirée. Un objectif programmé peut être présenté comme tel s'il a été choisi, sans faux progrès actuel. |

Si aucun objectif n'est choisi, proposer discrètement de consulter les objectifs, sans carte vide imposante. La mise en avant et son ordre relèvent d'une préférence utilisateur, non d'une priorité numérique inventée. Le nombre exact d'objectifs pouvant être sélectionnés et leur agencement seront confirmés en conception d'expérience ; la contrainte fonctionnelle est de conserver un aperçu limité et choisi.

## 6. Consultation d'un jour passé

L'existant permet de sélectionner un jour antérieur dans une bande de jours ou un tableau et d'y corriger un check-in. Cette capacité doit être conservée, sans que l'écran de consultation devienne un second « aujourd'hui » ambigu.

| ID | Exigence |
|---|---|
| DAY-D01 | Présenter la date sélectionnée et un retour immédiat à Aujourd'hui. |
| DAY-D02 | Consulter les habitudes et réalisations de ce jour avec leurs règles historiques, y compris les habitudes archivées lorsqu'elles étaient pertinentes ; aucune réinterprétation par la cible actuelle. |
| DAY-D03 | Autoriser une correction explicitement appliquée au jour affiché, avec date visible dans la saisie. Une correction ne change pas le jour réel ni la configuration historique. |
| DAY-D04 | Pour les durées passées, permettre la correction/saisie manuelle datée ; le lancement d'un chronomètre reste une action du présent et ne produit pas de session rétrospective artificielle. |
| DAY-D05 | Dans la vue historique, présenter les tâches effectivement terminées le jour sélectionné lorsqu'elles sont disponibles. Ne pas afficher la file actuelle À reprendre comme si elle appartenait au passé. |
| DAY-D06 | La création rapide de tâche depuis le contexte passé doit être clairement une création d'aujourd'hui ou être masquée jusqu'au retour à Aujourd'hui ; proposition : masquer la saisie en ligne et proposer le retour au présent. Ne jamais antidater silencieusement. |
| DAY-D07 | Les objectifs mis en avant actuels ne sont pas présentés comme leur état historique du jour consulté. Proposer un accès au détail si nécessaire, avec contexte actuel explicite. |
| DAY-D08 | Si minuit passe pendant une consultation historique, conserver la date explicitement sélectionnée ; en mode Aujourd'hui, mettre l'écran à jour sur la nouvelle date. Une saisie déjà ouverte conserve et affiche sa date cible explicite, avec confirmation si nécessaire. |

Préférer une bande de dates compacte et une navigation vers un historique plus complet plutôt qu'imposer le tableau de plusieurs semaines au quotidien. La profondeur exacte de navigation, le calendrier et les changements de période restent à définir avec Progression. Les tâches ne permettent pas de reconstruire rétroactivement une liste planifiée d'un jour passé à partir de leur seule date actuelle : afficher les réalisations disponibles, pas un historique inventé.

## 7. Architecture de navigation et création

| Destination principale | Rôle |
|---|---|
| Aujourd'hui | Agir : habitudes, tâches, objectifs mis en avant et accès secondaire à leur gestion. |
| Objectifs | Définir et suivre les résultats personnels, étapes et liens ; les nouveaux défis deviennent progressivement des modèles selon HABILITY-02. |
| Progression | Comprendre son évolution ; point d'entrée unifié vers statistiques, activité, séries, badges, bilans et historique détaillé. |

**A09 — approuvé :** regrouper les anciennes destinations Stats, Réussites et Activité dans Progression. Le regroupement est validé comme architecture fonctionnelle ; l'organisation interne, les statistiques, badges et bilans restent à auditer dans le module suivant. Ne pas supprimer l'accès aux contenus existants en attendant leur réorganisation. Pas de nouvel onglet principal Tâches ni Habitudes ; Gérer les habitudes et Toutes les tâches sont des vues secondaires accessibles depuis Aujourd'hui.

| ID | Exigence |
|---|---|
| DAY-N01 | Présenter les mêmes trois destinations métier principales sur les formats pris en charge ; accès aux réglages distinct et identifiable. |
| DAY-N02 | Préserver l'accès secondaire aux archives et à la réorganisation des habitudes, aux tâches à venir/sans date/terminées, aux détails d'habitudes et d'objectifs. |
| DAY-N03 | Retrouver Stats, Activité, Réussites et bilans depuis Progression après réorganisation ; ne pas casser la navigation interne ni les retours. |
| DAY-N04 | Proposer un menu commun Créer : Nouvelle habitude, Nouvel objectif, Nouvelle tâche, avec libellés explicites. Ne pas utiliser une action ambiguë qui crée un type différent selon un contexte non visible. |
| DAY-N05 | Maintenir des raccourcis contextuels : créer une tâche depuis Tâches, une habitude depuis sa gestion, un objectif depuis Objectifs. Un raccourci désigne clairement le type créé. |
| DAY-N06 | Préserver le retour au contexte pertinent après création, annulation ou consultation ; la nouvelle donnée est accessible immédiatement, même si un filtre actif la masquerait. |
| DAY-N07 | Lorsque des modifications non enregistrées existent, appliquer les règles de confirmation du formulaire ; ne pas perdre un texte saisi en changeant de destination sans information. |
| DAY-N08 | Accéder à l'espace privé via le menu personnel/profil d'Aujourd'hui, en deux actions accessibles ; l'option A est approuvée avec PCF-01 de Confidentialité. Ne pas imposer Réglages comme intermédiaire, ajouter un onglet ou exiger un geste secret. |
| DAY-N09 | Présenter la même entrée « Espace privé » avec ou sans coffre configuré, sans contenu, compteur, badge ni état privé. Sélectionner l'entrée ouvre la porte du coffre et non le contenu sans authentification. Le retour à Aujourd'hui verrouille le coffre selon HABILITY-06. |

Le menu commun reste atteignable, mais ne remplace pas la saisie rapide d'une tâche. Son emplacement précis, le traitement du bouton central actuellement présent et les libellés de navigation seront déterminés par la conception de l'interface, non par ce document. Les anciennes destinations devront disposer d'une correspondance explicite vers Progression ou une sous-vue lors de la migration de navigation.

**Accès personnel validé :** Aujourd'hui → menu personnel → Espace privé. Un avatar, des initiales ou une icône de profil en en-tête ouvre le menu, sans nécessiter de compte réseau. Sur ordinateur, utiliser le même menu accessible depuis l'en-tête ou la navigation latérale. Aucun cadenas indiquant l'état du coffre n'apparaît directement sur l'accueil ; seul le menu ouvert révèle la destination fonctionnelle. Réglages peut rester accessible séparément ou depuis ce menu, avec un éventuel raccourci secondaire vers le coffre. La position graphique exacte reste à décider après réception des maquettes. La discrétion du point d'accès ne remplace jamais l'authentification du coffre.

## 8. Mobile, tablette et ordinateur — A11

| Format | Organisation proposée |
|---|---|
| Mobile | En-tête compact, accès rapide aux habitudes et tâches, sections distinctes, aperçu limité des objectifs. Navigation quotidienne et actions accessibles au toucher. |
| Tablette | Même contenu et même logique ; disposition à une ou deux colonnes selon l'espace réellement disponible, sans forcer un tableau historique. |
| Ordinateur | Colonne principale d'habitudes ; colonne secondaire de tâches et d'objectifs mis en avant ; navigation latérale si adaptée. |

Le changement de format ne doit ni ajouter une fonctionnalité indispensable accessible uniquement sur ordinateur, ni modifier les compteurs, les dates ou les règles. L'ordre de lecture au clavier et lecteur d'écran doit rester compréhensible malgré la disposition en colonnes. Les composants de saisie et de validation doivent rester atteignables avec des intitulés explicites ; ne pas réserver une action utile à un survol, une couleur, une icône non légendée ou un geste de glisser-déposer. La configuration précise des points de rupture et la charte graphique relèvent de la conception UI.

## 9. Fiabilité, rappels, accessibilité et performances — A12

| ID | Garantie |
|---|---|
| DAY-F01 | Même configuration historique et mêmes données donnent les mêmes états dans Aujourd'hui, détails et Progression. Réutiliser les moteurs métier, ne pas les réimplémenter avec des règles divergentes. |
| DAY-F02 | Préserver la réactivité des validations existantes, notamment les check-ins optimistes ; réconcilier l'interface avec l'écriture réussie/échouée et permettre une nouvelle tentative sans doublon. |
| DAY-F03 | Ne pas bloquer toute la page à cause d'une lecture secondaire en cours ou d'une erreur isolée ; ne pas afficher de faux état vide avant résolution. Une section disponible reste utilisable. |
| DAY-F04 | Fonctionner hors ligne avec les données locales disponibles ; les actions essentielles n'exigent pas un réseau. |
| DAY-F05 | Préserver les protections de sauvegarde, l'avertissement quand nécessaire et l'accès au réglage correspondant ; ne pas supprimer ces mécanismes en simplifiant l'accueil. |
| DAY-F06 | Conserver les rappels utiles et les corrections d'oubli non culpabilisantes. Distinguer rappel d'habitude, moment de la journée et message de sauvegarde. Ne pas promettre des notifications de l'application fermée non supportées. |
| DAY-F07 | Veiller à ce que les données privées, y compris leurs noms, contributions, compteurs et état de chrono, ne soient jamais révélées dans les sections publiques ; respecter HABILITY-01/02 et la future politique Confidentialité. |
| DAY-F08 | Tester les changements de jour, de fuseau, de taille d'écran et de contexte de navigation ; une action doit toujours viser sa source et sa date métier prévues. |
| DAY-F09 | Fournir un retour perceptible textuel/visuel sur les états, des contrôles accessibles au clavier et au toucher, un focus cohérent et des contrastes suffisants ; ne pas dépendre uniquement de la couleur. |
| DAY-F10 | Mesurer les performances de l'accueil sur données représentatives et petit écran ; conserver ou adapter les mécanismes actuels de mémoïsation et de chargement lorsque utiles. Ne pas exiger le calcul intégral des bilans statistiques dans le rendu critique des actions. |

### Constats du code et changements à prévoir

| Élément existant inspecté | Traitement fonctionnel |
|---|---|
| `src/components/checkin/HomeScreen.tsx` : en-tête, bande de jours, filtres, liste, vue détaillée/tableau, réorganisation, autres habitudes et archives | Conserver le check-in et les corrections ; sortir la gestion et les vues analytiques, distinguer les trois modules. |
| `src/components/checkin/HomeAside.tsx` : DayCard et OngoingChallenges ; notices de récapitulatif dans HomeScreen | Conserver un résumé utile et non redondant ; déplacer les défis et récapitulatifs vers les modules appropriés. |
| `src/components/layout/tabs.ts`, `SideNav.tsx`, `BottomNav.tsx`, `src/App.tsx` | Réorganiser les destinations et la création commune, sans perdre l'accès aux anciens contenus. |
| `src/hooks/useToday.ts`, `useDonePlace.ts`, `useOptimisticCheckins.ts` et calculs de `HomeScreen` | Réutiliser les comportements utiles de date, préférence d'affichage et écritures réactives ; vérifier les nouvelles règles historiques et de quota. |
| Absence de module Task dans le modèle existant | Dépend de HABILITY-03 ; pas de traitement des tâches comme habitudes. |

Le constat repose sur l'inspection du code, non sur une validation visuelle des appareils ou des performances du nouvel écran. Les calculs existants du résumé du jour incluent notamment des réalisations supplémentaires dans ses cellules : la conformité au nouveau compteur devra être vérifiée et corrigée si nécessaire. L'usage exclusif des habitudes actuellement actives dans certaines vues doit également être revu pour les journées historiques archivées. Il ne s'agit pas d'affirmer que ces règles sont déjà implémentées.

## 10. Scénarios d'acceptation — à exécuter ultérieurement

| ID | Scénario | Résultat attendu |
|---|---|---|
| AT-DAY-01 | Ouvrir l'application au lancement ordinaire | Aujourd'hui, date actuelle et actions accessibles. |
| AT-DAY-02 | Aucun objet créé | États vides utiles ; possibilité de créer une habitude, une tâche et un objectif. |
| AT-DAY-03 | Aucune habitude active, plusieurs tâches ouvertes | Tâches disponibles et compteur indépendant ; pas de blocage. |
| AT-DAY-04 | Habitude fixe complète, une partielle, une non réalisée | Compteur de réussites complètes exact, partielle toujours ouverte et visible. |
| AT-DAY-05 | Habitude fixe en pause ou volontairement passée | Exclue du dénominateur du jour ; état explicite. |
| AT-DAY-06 | Réalisation bonus d'une habitude non attendue | Bonus visible, pas d'augmentation artificielle du compteur d'attentes fixes. |
| AT-DAY-07 | Quota 3 jours/semaine, 2 jours réalisés, période ouverte | 2/3 provisoire, ni troisième obligation quotidienne ni échec anticipé. |
| AT-DAY-08 | Quota ajusté zéro, aucune occurrence fixe | Aucun 0/0 ou 100 % fictif ; quota non évaluable distinct. |
| AT-DAY-09 | Filtrer les habitudes par catégorie | Liste filtrée ; résumé global stable et filtre réversible. |
| AT-DAY-10 | Habitude à moment du soir réalisée le matin | Réalisation enregistrée selon la règle du jour, pas bloquée par le moment. |
| AT-DAY-11 | Habitudes partiellement terminées et terminées | Aucune ligne dupliquée ; les terminées restent retrouvables. |
| AT-DAY-12 | Validation d'une habitude simple | Un geste, état et compteur cohérents. |
| AT-DAY-13 | Habitude quantité 12/20 | Partiel visible ; action ouvre/ajoute une valeur sans validation complète artificielle. |
| AT-DAY-14 | Habitude durée, démarrer puis mettre en pause | Chronomètre retrouvable ; temps non enregistré pas compté comme réussite. |
| AT-DAY-15 | Tenter un deuxième chrono alors qu'un premier est en pause | Aucun deuxième chrono ouvert ; action pour gérer la session en cours. |
| AT-DAY-16 | Routine 2/3 étapes | État partiel, pas de réussite complète. |
| AT-DAY-17 | Ouvrir le détail en touchant un intitulé | Pas de coche accidentelle. |
| AT-DAY-18 | Ouvrir Gérer les habitudes | Liste complète, réorganisation et archives accessibles sans encombrer Aujourd'hui. |
| AT-DAY-19 | Ajouter une tâche depuis sa section | Saisie directe, date d'aujourd'hui proposée. |
| AT-DAY-20 | Tâches ouverte hier, aujourd'hui, demain et Sans date | Seules les deux premières alimentent la file du jour ; date de celle À reprendre visible. |
| AT-DAY-21 | Valider une tâche | Compteur de tâches actualisé ; habitudes et objectifs inchangés. |
| AT-DAY-22 | Rouvrir une tâche terminée aujourd'hui | Retrait du compteur des terminées, retour au groupe prévu. |
| AT-DAY-23 | Longue liste d'habitudes sur téléphone | Accès aux tâches sans parcourir toutes les lignes d'habitudes. |
| AT-DAY-24 | Choisir un objectif à mettre en avant puis retirer la sélection | Aperçu ajouté puis retiré, objectif conservé. |
| AT-DAY-25 | Objectif avec valeur initiale inconnue ou régularité provisoire | Résultat conforme au module Objectifs, aucun faux pourcentage. |
| AT-DAY-26 | Objectif clos, supprimé ou arrêté parmi les objectifs mis en avant | Retiré de la vue quotidienne ; historique préservé lorsqu'il existe. |
| AT-DAY-27 | Habitude contribuant à un objectif visible | Une validation unique, résultat d'objectif recalculé sans second crédit. |
| AT-DAY-28 | Consulter hier ou une date antérieure | Date explicite, retour aujourd'hui, résultats historiques corrects. |
| AT-DAY-29 | Corriger une ancienne cible 20 pages après modification actuelle à 10 | Saisie et résultat calculés sur la cible applicable au jour passé. |
| AT-DAY-30 | Habitude aujourd'hui archivée, active à la date consultée | Historique accessible sans la faire réapparaître active aujourd'hui. |
| AT-DAY-31 | Vue passée, tenter une création de tâche | Action masquée avec retour possible, ou création actuelle explicitement signalée ; jamais d'antidatage silencieux. |
| AT-DAY-32 | Vue passée, tâche prévue ce jour mais réalisée plus tard | Non comptée comme terminée ce jour ; réalisation effective visible dans son historique correspondant. |
| AT-DAY-33 | Minuit en mode Aujourd'hui puis en consultation d'un jour passé | Présent actualisé ; date historique choisie conservée. |
| AT-DAY-34 | Ouvrir le menu Créer et utiliser les trois entrées | Le formulaire/type correspondant s'ouvre ; pas de création implicite d'un autre type. |
| AT-DAY-35 | Accéder aux anciens Stats, Activité, Réussites et bilans | Contenus retrouvables depuis Progression ; pas de destination perdue. |
| AT-DAY-36 | Annuler une création après modification non enregistrée | Retour cohérent et confirmation selon les règles du formulaire. |
| AT-DAY-37 | Redimensionner de mobile à ordinateur | Présentation adaptée, compteurs et données inchangés. |
| AT-DAY-38 | Navigation clavier et lecteur d'écran | Ordre de lecture logique, actions et états identifiables. |
| AT-DAY-39 | Échec d'écriture lors d'une action optimiste | État réconcilié, erreur perceptible et possibilité de réessayer. |
| AT-DAY-40 | Lecture d'objectifs lente ou indisponible, habitudes chargées | Actions d'habitudes disponibles ; section Objectifs signale son état. |
| AT-DAY-41 | Hors ligne, réalisation d'une habitude et d'une tâche | Données locales enregistrées sans réseau. |
| AT-DAY-42 | Rappel de sauvegarde pertinent, puis sauvegarde réalisée | Message accessible puis actualisé ; pas de message répétitif sans motif. |
| AT-DAY-43 | Coffre privé ouvert puis verrouillé, chrono privé éventuel | Aucune donnée ou identité privée révélée dans Aujourd'hui public. |
| AT-DAY-44 | Données abondantes, appareil de petite taille | Vérification mesurée de la réactivité de l'écran et des actions ; absence de calculs analytiques superflus empêchant l'usage. |
| AT-DAY-45 | Depuis Aujourd'hui, ouvrir le menu personnel puis Espace privé (mobile et ordinateur) | Porte d'accès privée atteignable sans passer par Réglages ; authentification préservée. |
| AT-DAY-46 | Comparer Aujourd'hui et le menu personnel avec et sans coffre configuré | Aucun compteur, badge, état ou contenu privé apparent ; même entrée disponible. |
| AT-DAY-47 | Revenir à Aujourd'hui après consultation privée | Coffre verrouillé et contenu privé absent des vues ordinaires ; trois destinations principales inchangées. |

Ces 47 scénarios décrivent des résultats attendus, pas des tests exécutés. Les critères quantitatifs de performance doivent être fixés sur un environnement de référence avant validation technique ; aucune performance nouvelle n'est revendiquée.

## 11. Précisions et dépendances avant v1.0

| Référence | Sujet | Position proposée / dépendance |
|---|---|---|
| PA-01 | Compteur du jour et quotas | Compteur des occurrences fixes attendues, avancement des quotas séparé ; vérifier les cas bonus, pauses, quotas ouverts et données historiques avec Habitudes. |
| PA-02 | Aperçu des objectifs | Sélection explicite utilisateur, au plus deux visibles en proposition, sans priorité imposée ; confirmer la présentation et la capacité de sélection dans la maquette. |
| PA-03 | Contexte historique et tâches | Jour passé clairement indiqué, réalisations réellement datées de ce jour, pas de création/validation silencieusement antidatée ; reporter la décision de présentation dans la prochaine révision des modules concernés. |
| PA-04 | Navigation Progression | Regroupement des anciennes destinations approuvé ; contenu interne, séries/badges/bilans et correspondances détaillées à auditer ensuite. |
| PA-05 | Confidentialité, sauvegarde et performance | Vérifier les garanties transversales du coffre, les copies et restauration, le chrono, les erreurs et les mesures de performance avant mise en production. |
| PA-06 | Accès à l'espace privé | Option A approuvée : menu personnel depuis Aujourd'hui, conformément à PCF-01. Confirmer seulement la présentation graphique, sans modifier le contrôle d'accès. |

Ces dépendances ne remettent pas en question les douze orientations approuvées ni le parcours d'accès privé validé. Les audits des six modules ont été effectués ; l'organisation visuelle finale et la conception technique seront élaborées après consolidation transversale des règles métier et revue des maquettes. Aucun code n'est modifié dans le cadre de ces spécifications.
