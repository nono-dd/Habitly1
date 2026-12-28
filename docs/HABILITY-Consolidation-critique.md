# Hability — Consolidation critique
Date : 27 décembre 2026 · développement local (aucune publication)

## Objectif

**Étape 06 (recette en cours) :** voir `HABILITY-Stabilisation-06-Recette.md` pour les corrections de chronomètre privé, rappels et préférences d'Aujourd'hui (121 tests ciblés distincts réussis, build et lint ciblé réussis ; 23 parcours Chromium distincts réussis après relance isolée du scénario volumineux). La recette complète, 19 anciens parcours à qualifier, les risques de chronomètre restants et les validations physiques restent ouverts.

**Suivi de stabilisation, 28 décembre 2026 :** consulter `HABILITY-Stabilisation-01-Coherence.md` pour l'alignement des calculs, `HABILITY-Stabilisation-02-Integrite.md` pour les nouvelles gardes de suppression, d'archivage et de restauration, `HABILITY-Stabilisation-03-Interfaces.md` pour les parcours secondaires et les composants communs, et `HABILITY-Stabilisation-04-Accessibilite.md` pour la recette clavier, modales, contrastes et petits écrans, et `HABILITY-Stabilisation-05-Performance-PWA.md` pour les mesures de performance et les scénarios hors ligne. Les constats ci-dessous décrivent l'état du 27 décembre ; les journaux d'étape indiquent les corrections et vérifications les plus récentes.
Fiabiliser et harmoniser les fonctionnalités déjà présentes, sans ajouts de périmètre. Le code existant et les données utilisateur restent le point de départ. Aucun effacement ni migration destructive n'a été lancé sur la base réelle.

## Changements
- En-têtes et contrôles communs : champs et actions cohérents, titre sans césure imposée à 320 px, détail d'habitude sur le bleu de marque, suivi en vert, cartes d'objectifs bleu nuit, états qualitatifs indisponibles sans 0 % trompeur.
- Entrées secondaires : gestion des habitudes depuis Aujourd'hui, réussites/activité depuis Progression, espace privé via menu personnel ; interfaces existantes conservées. Les défis ne sont pas une nouvelle fonctionnalité.
- Suppression confirmée : dialogue explicite avec focus initial sur Annuler ; attente d'écriture et retour d'erreur. L'archivage ne supprime rien. Suppression publique transactionnelle des journaux, défis et badges propres ; objectifs liés détachés, mesures indépendantes conservées, badge global historique maintenu.
- Suppression d'un objectif : étapes, mesures et bilans propres effacés ensemble ; habitudes et tâches indépendantes conservées. Une clôture historique reste clôturée même si sa preuve n'est plus vérifiable.
- Suppression privée : journaux chiffrés propres retirés, lien d'une note indépendante supprimé sans supprimer la note. Mutation transactionnelle. Des écritures tardives ne peuvent pas recréer un check-in d'une habitude effacée.
- Gels : P-05 partagé entre quota de régularité et séries. Déficit consommé à la clôture, aucune pénalité anticipée, bonus non compté dans la série. Pas de jour libre qualifié arbitrairement de raté dans le calendrier de quota.
- Progression : taux définitifs sur journées closes, graphiques hebdomadaires sur semaines closes, aucun quota mensuel réparti en semaines. Calendrier et jour de semaine fondés sur les attentes fixes ; objectif qualitatif calculé avec la même logique. Clôture datée pour les nouveaux objectifs clôturés, sans inventer les dates passées.
- Chargement asynchrone de la gestion, détail d'habitude, objectifs, réussites et activité. Entrée JS initiale minifiée de 538,12 kB à 438,41 kB (−18,5 %) ; gzip de 173,09 kB à 142,49 kB (−17,7 %). Mesure de build, pas mesure réseau ou temps de démarrage réel. Le PWA précache toujours l'application complète.

## Décision de suppression : conséquences
| Action | Historique propre | Objectifs liés | Badges | Copies anciennes |
|---|---|---|---|---|
| Archiver habitude | Conservé | Conservés | Conservés | Inchangées |
| Supprimer habitude publique | Supprimé, statistiques recalculées | Conservés, lien et crédit dépendant retirés | Propres supprimés, globaux conservés | Inchangées, avertissement explicite |
| Supprimer habitude privée | Supprimé dans coffre | Aucun lien public exposé | Aucun effet sur le public | Inchangées |
| Supprimer objectif | Étapes, relevés, bilans supprimés | Habitudes et tâches conservées | Globaux conservés | Inchangées |
| Supprimer tâche | Tâche et note propre supprimées | Pas de contribution implicite | Sans objet | Inchangées |

## Vérification et limites
- Compilation TypeScript et production Vite/PWA vérifiées.
- Les tests de données utilisent fake-indexeddb. Les tests navigateur Chromium utilisent une base isolée, pas le stockage utilisateur existant.
- La suite navigateur ciblée comprend 29 parcours, incluant la suppression avec objectif lié à 320 et 1280 px, les formulaires, identité, navigation, tâches, accès privé et mise en page.
- Le résultat de la dernière exécution est indiqué ci-dessous après son achèvement.
- À vérifier avant diffusion : lecteur d'écran réel, téléphone physique, migration sur copie de sauvegarde représentative, chemins navigateur historiques non couverts par la sélection et captures de référence obsolètes.
- Encore à consolider : les vues historiques anciennes (gestion avancée, calendriers et rappels hérités) qui utilisent l'ancien calcul journalier des quotas ; les données anciennes sans cible ne peuvent pas toutes être reconstituées. Les agrégations principales de Progression et objectifs qualitatifs sont alignées, les anciennes fonctions d'agrégation demeurent pour éviter une migration non contrôlée.
- L'état « réussite historique non vérifiable » ne conserve pas d'information effacée artificiellement ; il indique une preuve manquante. Une ancienne sauvegarde restaurée explicitement peut réintroduire des éléments effacés.
- Pas de déploiement, pas d'engagement de conformité intégrale à une norme d'accessibilité, pas de données personnelles réelles modifiées.

### Résultats consignés

- Suite complète Vitest : **1 003 / 1 003** réussis (80 fichiers).
- Après le dernier durcissement des écritures d’objectifs : **86 / 86** tests ciblés réussis (suppression, objectifs, création des étapes et annulation).
- Suite Playwright ciblée : **29 / 29** réussis, sur Chromium. La dernière série de gardes d’écriture est vérifiée séparément sur les tests de données.
- Correction du lint ciblé sur les composants et hooks modifiés ; pas de constat global sur tout le dépôt.
- Les tests de restauration des notes privées existantes préservent leur forme chiffrée ; le cas d’une restauration tardive après suppression simultanée de l’habitude associée reste à vérifier. Ne jamais conserver une clé de coffre dans un callback d’annulation global pour résoudre ce cas.
- Après le dernier build et les gardes d’écriture : **11 / 11** parcours Chromium de création et suppression réussis ; il s’agit d’un sous-ensemble des 29. Dernier build de production réussi, entrée JS 438,41 kB.
