# Hability — Revue de clôture du design

**Date :** 27 décembre 2026  
**Statut :** clôture visuelle recommandée, sous réserve de validation du propriétaire du projet ; corrections et vérifications à intégrer au développement. La livraison graphique n'est pas une validation technique de l'application.

## 1. Livraison examinée

- `Hability-maquettes.pdf` (58 pages : écrans mobiles, ordinateur, espace privé, planches du système, annexes non retenues).
- `hability-tokens(1).css`, `hability-selecteurs.css`, `hability-cartes.css`, `hability-taches.css`, `hability-objectifs.css`, `hability-themes.css`.
- Trois logos SVG (blanc, bleu élan, bleu nuit) et leurs aperçus WEBP. Les SVG ont le même cadre de vue et les couleurs attendues.

Méthode : lecture du texte extrait des 58 pages, revue des planches déjà transmises en images dans la conversation, lecture statique des six CSS et confrontation aux spécifications fonctionnelles HABILITY-01 à 06 et au design system local. La matérialisation du PDF pour un rendu complet a échoué ; la totalité des pages n'a donc pas été vérifiée visuellement. Aucun test d'intégration, appareil réel, lecteur d'écran, migration ou sécurité n'a été exécuté à cette étape.

## 2. Direction retenue pour l'intégration (recommandation)

Ne pas rouvrir les choix graphiques déjà approuvés : logo fourni, Archivo, palette d'origine, création globale en bleu nuit (COL10, 28 décembre 2026), validation/navigation bleu élan, vert pour les réalisations effectivement enregistrées, rose réservé à la marque et rouge fonctionnel aux erreurs/destructions. Conserver les trois destinations principales, les cartes d'habitudes à remplissage, la liste légère de tâches, les cartes objectives à valeurs réelles et marches, les formulaires progressifs et le menu personnel. Les thèmes sont des déclinaisons du même système, pas deux interfaces différentes.

Les pages 56–58 sont des annexes de recherche non retenues : ne pas les utiliser comme référence de production. Les décisions métier priment sur les exemples graphiques. Il n'est pas nécessaire de redessiner systématiquement les planches pour les écarts ci-dessous.

## 3. Écarts à corriger pendant l'intégration

| ID | Constat | Correction attendue | Priorité |
|---|---|---|---|
| RF01 | P. 3 : « 1 réalisée sur 4 » avec trois habitudes à attente fixe et une à quota de sport hebdomadaire. | 1 sur 3 pour les seules attentes fixes ; afficher séparément le quota 2/3, sans obligation quotidienne. Conserver les compteurs indépendants. HABILITY-04, §2. | P0 |
| RF02 | P. 3 : « Espace privé — Verrouillé » dans le menu public. | Même entrée « Espace privé » sans état, badge ou compteur, coffre configuré ou non. Les états appartiennent à la porte du coffre. Ne pas révéler une session privée par un conflit de chronomètre ordinaire. PRIV-U02, PRIV-H06. | P0 |
| RF03 | P. 7 et 21 : 12/13 et 36/39 à 93 % ; ces fractions s'arrondissent à 92 %, et les cibles affichées sont incohérentes avec le quota constant de 3 jours/semaine et le principe de périodes closes contenues. 12/20 pages apparaît comme « Non réalisée ». | Produire les chiffres depuis le moteur métier sur les dates historiques, exclure les fenêtres de quota incomplètes du résultat définitif, exclure aujourd'hui de la régularité définitive, conserver le statut « Partiellement réalisée ». HABILITY-01, HABILITY-05 §2. | P0 |
| RF04 | P. 7, 22 : gestion des habitudes illustrée principalement par pause/reprise et suppression ; p. 54 : confirmation de suppression sans détail des effets sur les objectifs associés. | Prévoir archivage/réactivation distincts de la suppression ; indiquer les conséquences de suppression sur les contributions, liens et statistiques réellement concernés. HABILITY-01, HABILITY-02. | P0 |
| RF05 | P. 29–30 : création du coffre et confirmation du secret, sans explication visible de l'impossibilité de récupération. | Informer avant création : sans le secret, les données privées ne sont pas récupérables ; expliquer les limites de protection sans promesse absolue. HABILITY-06. | P0 |
| RF06 | P. 3 : « Se déconnecter » ; p. 24 : profil illustré par un prénom local. | N'afficher une déconnexion que si une authentification ordinaire existe effectivement ; ne pas confondre le verrouillage du coffre et celui de l'application. | P1 |
| RF07 | P. 54 : « Rien n'est perdu » en cas d'échec et message de stockage plein. | Dire que la saisie reste disponible dans le formulaire si c'est effectivement le cas ; ne diagnostiquer l'espace insuffisant que si la cause est connue. L'état vert n'apparaît qu'après confirmation d'écriture. | P0 |

## 4. Écarts techniques du kit CSS

| ID | Constat statique | Condition de mise en œuvre |
|---|---|---|
| RF08 | `hability-tokens(1).css` charge Archivo par un import Google Fonts. | Auto-héberger les fichiers et la licence de la police ; aucun accès réseau nécessaire à l'interface. |
| RF09 | `hability-themes.css` introduit des variables sémantiques `--fond`, `--carte`, `--encre`, etc., mais le `body` et des cartes `.hab`, `.ts` continuent de consommer des variables de couleur primitives. Plusieurs surcharges utilisent d'autres noms de composants (`.cree`, `.b-s`, etc.). | Unifier un seul registre de rôles avec les jetons existants ; vérifier le thème sombre de chaque état et éviter les styles globaux concurrents. Tout duplicat de contenu à des fins de contraste doit rester invisible aux technologies d'assistance. |
| RF10 | `hability-taches.css` : `.tl .case.att input:checked+.v` peut afficher le vert alors que l'écriture est encore en attente. | Seul l'état réellement persisté définit la réalisation ; gérer l'attente, le refus, la réouverture et les tentatives répétées dans la logique applicative. |
| RF11 | Contour de création sur rail bleu conditionné par `prefers-contrast:more` ; bordure d'erreur des champs susceptible d'être remplacée par la bordure de focus. | Contour visible sur le rail par défaut selon les jetons candidats ; focus distinct qui préserve l'indication d'erreur. |
| RF12 | Segments et grands chiffres en `white-space:nowrap` ; animations sans traitement explicite du mouvement réduit dans le kit livré. | Vérifier à 320/390 px, zoom, textes longs, grandes valeurs et clavier, puis adapter la disposition et les animations selon les préférences. |

Les CSS sont des références de conception ; ils ne constituent ni des composants React fonctionnels ni un moteur de suivi. Ne pas les importer en bloc dans l'application active avant harmonisation. Les règles actuelles de `base.css` et `tokens.css` restent utiles jusqu'à leur migration contrôlée.

## 5. Suite recommandée : intégration progressive

1. Inventorier le code, les dépendances et les données persistées ; établir les tests de non-régression et sécuriser les migrations avec sauvegarde.
2. Intégrer logo, police locale, jetons sémantiques clair/sombre, châssis responsive et composants élémentaires (sans modifier les données utilisateur).
3. Mettre en conformité les habitudes et leur historique, puis assembler Aujourd'hui avec ses compteurs indépendants et la liste des tâches.
4. Intégrer les objectifs avec leurs méthodes et liens, puis la progression, en utilisant le même moteur métier et les configurations historiques.
5. Intégrer profil/réglages et espace privé avec les garanties de confidentialité, de verrouillage et de sauvegarde avant activation de fonctions sensibles.
6. Vérifier les parcours réels, l'accessibilité, le comportement hors ligne, les cas limites temporels, la migration et les erreurs d'enregistrement avant livraison.

**Critère de clôture graphique :** la direction est suffisamment définie pour commencer le développement ; les questions fonctionnelles résiduelles sont des critères d'acceptation et non une nouvelle campagne de maquettes. Ne pas considérer une maquette interactive comme preuve de la conformité de l'application.


## 7. Suivi de la consolidation du 27 décembre 2026

Voir `docs/HABILITY-Consolidation-critique.md` pour les modifications réellement intégrées et la campagne de régression. RF04 est traité par la suppression transactionnelle, le dialogue de conséquences et la conservation des objectifs liés. RF03 est traité sur les indicateurs définitifs de Progression, les quotas et les objectifs qualitatifs ; les calculs journaliers historiques des vues héritées restent à aligner. Les composants déjà présents ont été réutilisés autant que possible ; la charte originale et les trois destinations principales sont conservées. Une vérification des captures a conduit à modifier les en-têtes sur petits écrans. Les conditions de vérification sur appareil réel et avec technologies d’assistance demeurent.
