# Hability — Recherche UX et design system
**26 décembre 2026 — dossier de recherche associé au Design System v0.1**

## 1. Méthode et état des consultations

Sources : [accueil Tekiyo Labs](https://labs.tekiyo.eu/fr), [recherche](https://labs.tekiyo.eu/fr/research), [catalogue français des articles](https://labs.tekiyo.eu/fr/blog) et [composants](https://labs.tekiyo.eu/fr/components). Le catalogue exposait 88 articles uniques : les 88 textes ont été récupérés (pas de page d'article manquante). Revue de l'ensemble par titres, introductions et structure, avec examen ciblé des sections de recommandations et limites de 26 textes directement pertinents. Il ne s'agit pas d'une lecture critique exhaustive mot à mot des 88 articles ni d'une vérification indépendante de toutes leurs études primaires. La bibliothèque de composants est annoncée en préparation, et la route Applications consultée ne rendait pas de contenu exploitable. La page Recherche exposait un lien vers les articles ; aucune bibliothèque de composants existante n'a donc été reprise.

La méthode adaptée au produit est : comprendre une tâche, proposer un changement, expliciter son mécanisme supposé, vérifier le résultat, transmettre sous forme de règle et de test. Tekiyo distingue résultats publiés, illustrations et hypothèses produit : ne pas importer une taille d'effet ni prétendre que Hability est déjà validée. Les recommandations ci-dessous sont des propositions Hability, pas des conclusions scientifiques spécifiques à Hability.

## 2. Synthèse des lectures prioritaires (26)

| Lectures (liens vers le texte) | Analyse / implication Hability | Vérification proposée |
|---|---|---|
| [Regroupement](https://labs.tekiyo.eu/fr/blog/grouping-creates-interface-structure), [saillance](https://labs.tekiyo.eu/fr/blog/salience-is-not-understanding), [bandeau](https://labs.tekiyo.eu/fr/blog/a-banner-can-hide-a-link-in-plain-sight) | L'organisation doit correspondre à la relation métier ; visibilité n'est pas compréhension. Alléger le grand en-tête, regrouper habitudes et tâches séparément, afficher le statut auprès de l'action. | L'utilisateur repère la tâche à faire et explique le résultat d'une action. |
| [Surcharge de choix](https://labs.tekiyo.eu/fr/blog/choice-overload-is-conditional), [coût mémoire](https://labs.tekiyo.eu/fr/blog/the-memory-cost-of-an-interface), [défauts et choix actif](https://labs.tekiyo.eu/fr/blog/defaults-and-active-choice) | Le nombre d'options optimal dépend du contexte ; privilégier les champs fréquents, l'aperçu et les options avancées sans cacher les réglages importants. | Créer et corriger une habitude ; comparer formulaire court/long à informations équivalentes. |
| [Série interrompue](https://labs.tekiyo.eu/fr/blog/a-broken-streak-changes-the-next-choice), [cadrage](https://labs.tekiyo.eu/fr/blog/survival-and-mortality-frames-differ), [nouveaux départs](https://labs.tekiyo.eu/fr/blog/fresh-starts-follow-temporal-landmarks) | La manière de présenter une absence peut peser sur la reprise ; les repères calendaires ne garantissent pas un changement durable. Présenter l'effort passé sans masquer l'absence, régularité avant séries. | Comparer un retour factuel et un compteur de série remis à zéro ; observer une reprise réelle, pas uniquement un clic. |
| [Plans conditionnels](https://labs.tekiyo.eu/fr/blog/if-then-plans-target-specific-obstacles), [nudges et biais de publication](https://labs.tekiyo.eu/fr/blog/nudge-effects-shrink-under-publication-bias-adjustment), [prédiction de récompense](https://labs.tekiyo.eu/fr/blog/reward-prediction-is-not-a-dopamine-hook) | Ne pas ajouter de mécanisme universel de motivation ou d'engagement. Un plan si/alors peut être expérimenté plus tard pour un obstacle concret choisi par la personne, sans imposer un nouveau champ. | Comparer à un rappel simple, documenter nullité et effets indésirables. Ne pas promettre de gains. |
| [Chiffres tabulaires](https://labs.tekiyo.eu/fr/blog/tabular-figures-align-places-in-a-column), [dénominateur explicite](https://labs.tekiyo.eu/fr/blog/a-frequency-tree-keeps-the-positive-cases-together), [incertitude](https://labs.tekiyo.eu/fr/blog/communicating-uncertainty) | Stabiliser les chiffres en mouvement ; afficher numérateur, dénominateur, période et données non évaluables. La recherche sur les fréquences ne valide pas nos statistiques d'habitudes, mais suggère un affichage traçable. | Lire 375/1000, 3/8, 2/3 semaine, distinguer données manquantes et zéro. |
| [Rayon](https://labs.tekiyo.eu/fr/blog/the-radius-says-who-it-is-for), [contours arrondis](https://labs.tekiyo.eu/fr/blog/a-curved-contour-can-win-a-brief-comparison), [illusion de longueur](https://labs.tekiyo.eu/fr/blog/a-line-length-illusion-is-not-a-button-guideline) | Préserver les rayons fournis et l'alignement optique ; les préférences de forme ne prouvent pas l'utilisabilité ni une cible démographique universelle. | Vérifier les cartes et cibles à taille réelle, comparer choix corrects, pas seulement beauté. |
| [Immobilité](https://labs.tekiyo.eu/fr/blog/when-to-leave-an-interface-still), [continuité du mouvement](https://labs.tekiyo.eu/fr/blog/motion-preserves-continuity), [cécité au changement](https://labs.tekiyo.eu/fr/blog/change-blindness-is-not-inattentional-blindness) | Un mouvement doit signifier une transition, jamais faire vivre une information uniquement dans celle-ci. La détection d'un changement ne se résume pas à l'attention. | Tester mouvement réduit, deux gestes successifs, retour après animation, comparaison statique. |
| [Friction et récupération](https://labs.tekiyo.eu/fr/blog/friction-and-error-recovery), [obstacles à la sortie](https://labs.tekiyo.eu/fr/blog/cancellation-obstacles-can-be-observed-directly), [confiance ajustée](https://labs.tekiyo.eu/fr/blog/calibrating-reliance-on-automation) | Confirmation proportionnelle à la conséquence ; annulation fiable pour le fréquent/réversible. Interprétation de phrase vérifiable et modifiable. Sortie du coffre simple, mais protection substantielle. | Corriger une réalisation, archiver et supprimer sans confusion, refuser une interprétation automatique. |
| [Reprise](https://labs.tekiyo.eu/fr/blog/resuming-interrupted-work), [cartes de chaleur](https://labs.tekiyo.eu/fr/blog/the-evidence-behind-a-heatmap) | Une reprise rétablit le contexte et l'état réel, sans révéler d'information privée ; un clic ou une carte de chaleur ne prouve pas la compréhension. | Simuler interruption, rechargement et échec d'écriture ; mesurer séquence de tâches sans instrumentation intrusive. |

## 3. Références complémentaires (réellement consultées)

| Source | Apport | Application |
|---|---|---|
| [Nielsen Norman Group — Design Systems 101](https://www.nngroup.com/articles/design-systems-101/) | Rôles, jetons, composants réutilisables et règles d'usage. | Découpler marque, sémantique et composants. |
| [Jakob Nielsen — 10 Usability Heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) | État visible, cohérence, reconnaissance, minimalisme et récupération. | Action principale identifiable, feedback, textes concrets, annulation. |
| [GOV.UK Design System](https://design-system.service.gov.uk/) et [Components](https://design-system.service.gov.uk/components/) | Styles, composants et patterns guidés par les tâches. | Documenter quand employer chaque composant plutôt qu'une simple galerie. |
| [USWDS — Documentation](https://designsystem.digital.gov/documentation/) | Jetons comme unités communes, composants et implémentation. | Architecture CSS et nomenclature sémantique. |
| [DWP — How to use the Design System](https://design-system.dwp.gov.uk/get-started/how-to-use) | Les patterns réutilisables nécessitent encore des tests en contexte. | Ne pas confondre conformité d'un composant et accessibilité du parcours. |
| [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Référentiel normatif : contraste, usage non exclusif de la couleur, reflow, focus, tailles de cibles, navigation au clavier. | Cible AA et tests explicites ; aucune certification actuelle. |

## 4. Catalogue complet — classement de pertinence

A : examiné en priorité pour les décisions du design system (26). B : complément utile ou transférable avec prudence (25). C : hors du cœur immédiat (IA/recherche, vente, réseaux, biomimétisme ou sujet spécialisé), utile surtout comme culture méthodologique (37). Tous les textes ont été récupérés ; ce classement ne prétend pas que toutes les études ou conclusions s'appliquent à Hability. Les titres sont ceux des articles, les regroupements sont propres au projet.

| Nº | Article | Pertinence | Accès |
|---:|---|---|---|
| 1 | [Une date peut modifier le classement d’un passage](https://labs.tekiyo.eu/fr/blog/a-date-tag-can-shift-a-ranking) | C — hors cœur | Récupéré |
| 2 | [Survie et mortalité décrivent le même résultat et conduisent pourtant à des choix différents](https://labs.tekiyo.eu/fr/blog/survival-and-mortality-frames-differ) | A — directe | Récupéré |
| 3 | [L’information située au milieu d’une longue entrée est utilisée moins fiablement que celle des extrémités](https://labs.tekiyo.eu/fr/blog/the-middle-of-a-long-context-is-weaker) | C — hors cœur | Récupéré |
| 4 | [Le raisonnement affiché par un modèle ne reflète pas toujours le calcul qui produit sa réponse](https://labs.tekiyo.eu/fr/blog/visible-reasoning-is-not-always-the-computation) | C — hors cœur | Récupéré |
| 5 | [Un chiffre dans une étude de cas décrit toujours un seul cas](https://labs.tekiyo.eu/fr/blog/a-number-in-a-case-study-is-still-one-case) | B — complément | Récupéré |
| 6 | [Certaines expériences observent une préférence pour les sources en anglais](https://labs.tekiyo.eu/fr/blog/language-preference-in-multilingual-retrieval) | C — hors cœur | Récupéré |
| 7 | [Les effets des nudges publiés se réduisent lorsque la publication sélective est modélisée](https://labs.tekiyo.eu/fr/blog/nudge-effects-shrink-under-publication-bias-adjustment) | A — directe | Récupéré |
| 8 | [L’ordre dans lequel les options sont présentées peut changer la réponse d’un modèle](https://labs.tekiyo.eu/fr/blog/option-order-changes-the-answer) | C — hors cœur | Récupéré |
| 9 | [Une illusion sur la longueur d’une ligne n’est pas une règle pour les boutons](https://labs.tekiyo.eu/fr/blog/a-line-length-illusion-is-not-a-button-guideline) | A — directe | Récupéré |
| 10 | [Un titre négatif n’explique que le premier clic](https://labs.tekiyo.eu/fr/blog/a-negative-headline-is-only-the-first-click) | B — complément | Récupéré |
| 11 | [Les changements de mot de passe ont été rares après les fuites étudiées](https://labs.tekiyo.eu/fr/blog/password-changes-after-a-breach-are-rare) | B — complément | Récupéré |
| 12 | [Le meilleur espacement dépend du moment où le souvenir sera utile](https://labs.tekiyo.eu/fr/blog/the-best-spacing-gap-follows-the-retention-interval) | B — complément | Récupéré |
| 13 | [La robe montre comment un éclairage ambigu change la couleur perçue](https://labs.tekiyo.eu/fr/blog/the-dress-shows-color-constancy-under-ambiguous-light) | B — complément | Récupéré |
| 14 | [Une prévision a besoin d’une trace des travaux comparables déjà terminés](https://labs.tekiyo.eu/fr/blog/a-forecast-needs-comparable-finished-work) | B — complément | Récupéré |
| 15 | [La surcharge de choix dépend des conditions](https://labs.tekiyo.eu/fr/blog/choice-overload-is-conditional) | A — directe | Récupéré |
| 16 | [Le récit de l’internet des forêts est allé plus loin que les observations de terrain](https://labs.tekiyo.eu/fr/blog/mycorrhizal-networks-and-citation-bias) | C — hors cœur | Récupéré |
| 17 | [La douleur de payer varie selon les personnes et selon le contexte](https://labs.tekiyo.eu/fr/blog/the-pain-of-paying-varies-by-person-and-context) | C — hors cœur | Récupéré |
| 18 | [Une note moyenne parfaite n’est pas toujours celle qui vend le mieux](https://labs.tekiyo.eu/fr/blog/a-perfect-rating-can-look-too-good) | C — hors cœur | Récupéré |
| 19 | [Un signal de quorum bactérien laisse place à des réponses individuelles différentes](https://labs.tekiyo.eu/fr/blog/a-quorum-signal-leaves-room-for-variation) | C — hors cœur | Récupéré |
| 20 | [Une seule mesure décrit mal la stabilité des citations](https://labs.tekiyo.eu/fr/blog/citation-sets-drift-between-runs) | C — hors cœur | Récupéré |
| 21 | [Un document lu par un agent peut porter des instructions que l’utilisateur n’a jamais écrites](https://labs.tekiyo.eu/fr/blog/documents-can-carry-instructions-to-agents) | C — hors cœur | Récupéré |
| 22 | [Un plan conditionnel aide surtout lorsqu’un obstacle précis se présente](https://labs.tekiyo.eu/fr/blog/if-then-plans-target-specific-obstacles) | A — directe | Récupéré |
| 23 | [Un modèle qui juge des textes peut favoriser ses propres sorties, et leur reconnaissance peut y contribuer](https://labs.tekiyo.eu/fr/blog/a-model-judge-recognizes-its-own-style) | C — hors cœur | Récupéré |
| 24 | [Les obstacles à la résiliation s’observent avant que leur coût soit connu](https://labs.tekiyo.eu/fr/blog/cancellation-obstacles-can-be-observed-directly) | A — directe | Récupéré |
| 25 | [La cécité au changement n’est pas la cécité attentionnelle](https://labs.tekiyo.eu/fr/blog/change-blindness-is-not-inattentional-blindness) | A — directe | Récupéré |
| 26 | [Les séquences de demandes fonctionnent sous conditions, pas par défaut](https://labs.tekiyo.eu/fr/blog/request-sequences-have-conditions) | C — hors cœur | Récupéré |
| 27 | [Les chiffres tabulaires alignent les rangs dans une colonne](https://labs.tekiyo.eu/fr/blog/tabular-figures-align-places-in-a-column) | A — directe | Récupéré |
| 28 | [Une marque citée peut être celle que la réponse écarte](https://labs.tekiyo.eu/fr/blog/a-cited-brand-can-be-the-option-an-answer-rejects) | C — hors cœur | Récupéré |
| 29 | [Le commentaire épinglé ne touche pas le même public que la vidéo](https://labs.tekiyo.eu/fr/blog/a-pinned-comment-has-a-conditional-audience) | C — hors cœur | Récupéré |
| 30 | [Un nombre tiré au hasard peut devenir une référence lorsqu’on estime une quantité](https://labs.tekiyo.eu/fr/blog/a-random-number-can-become-a-comparison) | B — complément | Récupéré |
| 31 | [Les bandeaux influencent le consentement aux cookies et la fatigue reste une hypothèse](https://labs.tekiyo.eu/fr/blog/cookie-consent-responds-to-design-more-than-fatigue) | B — complément | Récupéré |
| 32 | [Le paiement échelonné est associé à des achats plus fréquents](https://labs.tekiyo.eu/fr/blog/paying-in-installments-softens-the-price) | C — hors cœur | Récupéré |
| 33 | [Un groupe d’achat n’a pas d’effectif fixe](https://labs.tekiyo.eu/fr/blog/a-buying-group-has-no-fixed-headcount) | C — hors cœur | Récupéré |
| 34 | [Un contour arrondi peut l’emporter lors d’un jugement rapide](https://labs.tekiyo.eu/fr/blog/a-curved-contour-can-win-a-brief-comparison) | A — directe | Récupéré |
| 35 | [Un modèle utilisé comme juge peut favoriser les réponses longues, et cette préférence peut être corrigée](https://labs.tekiyo.eu/fr/blog/a-judge-model-leans-toward-length) | C — hors cœur | Récupéré |
| 36 | [Eastgate a emprunté aux termitières un processus dont le mécanisme a été révisé depuis](https://labs.tekiyo.eu/fr/blog/eastgate-copied-a-process-not-a-mound) | C — hors cœur | Récupéré |
| 37 | [Les débuts de semaine et les anniversaires marquent parfois le début d’un effort](https://labs.tekiyo.eu/fr/blog/fresh-starts-follow-temporal-landmarks) | A — directe | Récupéré |
| 38 | [Un bandeau bien visible peut faire disparaître un lien](https://labs.tekiyo.eu/fr/blog/a-banner-can-hide-a-link-in-plain-sight) | A — directe | Récupéré |
| 39 | [L’ouverture d’un coffre à butin a un avant et un après](https://labs.tekiyo.eu/fr/blog/a-loot-box-reveal-has-a-before-and-an-after) | B — complément | Récupéré |
| 40 | [Une chute de portée ne suffit pas à identifier un bannissement invisible](https://labs.tekiyo.eu/fr/blog/a-reach-drop-does-not-identify-a-shadowban) | C — hors cœur | Récupéré |
| 41 | [Un résumé modifie la façon de compter les clics](https://labs.tekiyo.eu/fr/blog/a-summary-changes-which-clicks-are-counted) | C — hors cœur | Récupéré |
| 42 | [Une première offre ancre la négociation, et l’ancrage peut être contré](https://labs.tekiyo.eu/fr/blog/first-offers-anchor-negotiations) | C — hors cœur | Récupéré |
| 43 | [Un prix barré doit pouvoir se lire dans un historique](https://labs.tekiyo.eu/fr/blog/a-crossed-out-price-needs-a-price-history) | C — hors cœur | Récupéré |
| 44 | [Un arbre de fréquences rend visible le dénominateur d’un résultat positif](https://labs.tekiyo.eu/fr/blog/a-frequency-tree-keeps-the-positive-cases-together) | A — directe | Récupéré |
| 45 | [Les effets cognitifs du téléphone posé sur le bureau restent incertains](https://labs.tekiyo.eu/fr/blog/a-phone-on-the-desk-and-a-contested-effect) | B — complément | Récupéré |
| 46 | [Une seconde tâche ne mesure pas une réserve de volonté](https://labs.tekiyo.eu/fr/blog/a-second-task-does-not-measure-a-willpower-reserve) | B — complément | Récupéré |
| 47 | [Le mouvement des lèvres peut changer la syllabe entendue](https://labs.tekiyo.eu/fr/blog/a-visible-mouth-can-change-a-heard-syllable) | C — hors cœur | Récupéré |
| 48 | [Une série interrompue peut changer la décision de reprendre un exercice](https://labs.tekiyo.eu/fr/blog/a-broken-streak-changes-the-next-choice) | A — directe | Récupéré |
| 49 | [L’ordre des audiences de libération conditionnelle ne mesurait pas la faim des juges](https://labs.tekiyo.eu/fr/blog/a-hearing-order-is-not-a-measure-of-hunger) | C — hors cœur | Récupéré |
| 50 | [Un ingénieur raconte comment le martin-pêcheur lui a inspiré le nez du Shinkansen](https://labs.tekiyo.eu/fr/blog/a-kingfisher-suggested-a-train-nose) | C — hors cœur | Récupéré |
| 51 | [Un blob a formé un réseau comparable au réseau ferroviaire de Tokyo](https://labs.tekiyo.eu/fr/blog/a-slime-mold-did-not-redesign-tokyo) | C — hors cœur | Récupéré |
| 52 | [L’effet de leurre dépend de la manière dont les options sont représentées](https://labs.tekiyo.eu/fr/blog/decoy-effects-depend-on-representation) | B — complément | Récupéré |
| 53 | [Un score de benchmark demande un historique de ce que le modèle a pu voir](https://labs.tekiyo.eu/fr/blog/a-benchmark-score-needs-a-provenance) | B — complément | Récupéré |
| 54 | [Optimiser une récompense de substitution peut dégrader la qualité qu’elle devait mesurer](https://labs.tekiyo.eu/fr/blog/a-proxy-reward-can-be-gamed) | B — complément | Récupéré |
| 55 | [Les cotisations ont augmenté dans un premier programme d’épargne avec hausses automatiques](https://labs.tekiyo.eu/fr/blog/automatic-saving-sidesteps-present-bias) | B — complément | Récupéré |
| 56 | [Des modèles qui apprennent de modèles](https://labs.tekiyo.eu/fr/blog/models-that-learn-from-models) | C — hors cœur | Récupéré |
| 57 | [Ce que vaut le « 90 % » d’une IA](https://labs.tekiyo.eu/fr/blog/what-ninety-percent-is-worth) | C — hors cœur | Récupéré |
| 58 | [Comment un « oui, si… » devient une commande](https://labs.tekiyo.eu/fr/blog/the-choice-hidden-in-a-sales-pitch) | C — hors cœur | Récupéré |
| 59 | [Ce qui doit rester immobile dans une interface](https://labs.tekiyo.eu/fr/blog/when-to-leave-an-interface-still) | A — directe | Récupéré |
| 60 | [Le rayon dit à qui il s’adresse](https://labs.tekiyo.eu/fr/blog/the-radius-says-who-it-is-for) | A — directe | Récupéré |
| 61 | [Lundi est un cercle](https://labs.tekiyo.eu/fr/blog/monday-is-a-circle) | C — hors cœur | Récupéré |
| 62 | [Même question, quatre-vingts réponses](https://labs.tekiyo.eu/fr/blog/same-question-eighty-answers) | C — hors cœur | Récupéré |
| 63 | [Le modèle qui ne savait plus où il en était](https://labs.tekiyo.eu/fr/blog/the-model-that-forgot-where-it-was) | C — hors cœur | Récupéré |
| 64 | [Attends, attends, attends](https://labs.tekiyo.eu/fr/blog/wait-wait-wait) | C — hors cœur | Récupéré |
| 65 | [Retracer l’intention d’achat](https://labs.tekiyo.eu/fr/blog/making-time-inspectable) | B — complément | Récupéré |
| 66 | [Une silhouette n’est pas une explication](https://labs.tekiyo.eu/fr/blog/a-silhouette-is-not-an-explanation) | B — complément | Récupéré |
| 67 | [Les données derrière une carte de chaleur](https://labs.tekiyo.eu/fr/blog/the-evidence-behind-a-heatmap) | A — directe | Récupéré |
| 68 | [Le coût mémoire d’une interface](https://labs.tekiyo.eu/fr/blog/the-memory-cost-of-an-interface) | A — directe | Récupéré |
| 69 | [Les systèmes adaptatifs ont besoin d’une rétroaction bornée](https://labs.tekiyo.eu/fr/blog/adaptive-systems-need-bounded-feedback) | B — complément | Récupéré |
| 70 | [Une confiance ajustée compte plus qu’une confiance maximale](https://labs.tekiyo.eu/fr/blog/calibrating-reliance-on-automation) | A — directe | Récupéré |
| 71 | [Communiquer l’incertitude comme une information de décision](https://labs.tekiyo.eu/fr/blog/communicating-uncertainty) | A — directe | Récupéré |
| 72 | [Le contexte façonne la valeur perçue](https://labs.tekiyo.eu/fr/blog/context-shapes-perceived-value) | B — complément | Récupéré |
| 73 | [Les réglages par défaut et les conditions d’un choix actif](https://labs.tekiyo.eu/fr/blog/defaults-and-active-choice) | A — directe | Récupéré |
| 74 | [La visibilité dans la recherche commence par un document observable](https://labs.tekiyo.eu/fr/blog/discovery-rendering-and-indexing) | C — hors cœur | Récupéré |
| 75 | [La fluidité de traitement et les limites de l’aisance ressentie](https://labs.tekiyo.eu/fr/blog/fluency-and-judgment) | B — complément | Récupéré |
| 76 | [Friction, erreurs et valeur de la récupération](https://labs.tekiyo.eu/fr/blog/friction-and-error-recovery) | A — directe | Récupéré |
| 77 | [Le regroupement crée la structure d’une interface](https://labs.tekiyo.eu/fr/blog/grouping-creates-interface-structure) | A — directe | Récupéré |
| 78 | [Une citation par l’IA exige une source découverte et une affirmation étayée](https://labs.tekiyo.eu/fr/blog/measuring-ai-citations) | C — hors cœur | Récupéré |
| 79 | [Le mouvement doit préserver un changement compréhensible](https://labs.tekiyo.eu/fr/blog/motion-preserves-continuity) | A — directe | Récupéré |
| 80 | [Les motifs naturels exigent des tests fonctionnels](https://labs.tekiyo.eu/fr/blog/natural-patterns-need-functional-tests) | B — complément | Récupéré |
| 81 | [La popularité et la qualité des preuves sont deux variables distinctes](https://labs.tekiyo.eu/fr/blog/popularity-is-not-evidence) | B — complément | Récupéré |
| 82 | [Les décisions d’achat en situation d’incertitude](https://labs.tekiyo.eu/fr/blog/purchase-decisions-under-uncertainty) | B — complément | Récupéré |
| 83 | [Portée, rétention et valeur mesurent des résultats différents](https://labs.tekiyo.eu/fr/blog/reach-retention-and-editorial-value) | B — complément | Récupéré |
| 84 | [Se souvenir du contenu, de la source et du contexte](https://labs.tekiyo.eu/fr/blog/remembering-content-source-and-context) | B — complément | Récupéré |
| 85 | [Restaurer un écran ne restaure pas une tâche](https://labs.tekiyo.eu/fr/blog/resuming-interrupted-work) | A — directe | Récupéré |
| 86 | [La prédiction de la récompense n’est pas un crochet à dopamine](https://labs.tekiyo.eu/fr/blog/reward-prediction-is-not-a-dopamine-hook) | A — directe | Récupéré |
| 87 | [La conversation commerciale comme compréhension partagée](https://labs.tekiyo.eu/fr/blog/sales-conversations-as-joint-understanding) | C — hors cœur | Récupéré |
| 88 | [La saillance n’est pas la compréhension](https://labs.tekiyo.eu/fr/blog/salience-is-not-understanding) | A — directe | Récupéré |

## 5. Limites et suite

Le site n'est pas une validation du produit. Les 88 lectures ne sont pas 88 preuves indépendantes ; beaucoup sont des analyses d'un autre domaine. Ne pas généraliser la psychologie de l'achat, la perception en laboratoire ou les mesures d'attention au suivi d'habitudes sans test propre. Les articles d'IA et de vente ne justifient ni ajout d'IA ni mécanismes commerciaux à Hability. Les ressources d'accessibilité sont des exigences de conception et un plan de test, et non un audit du rendu final. Le design system est une base versionnée, à tester sur les parcours réels et à simplifier si une variante ne démontre aucun bénéfice.

