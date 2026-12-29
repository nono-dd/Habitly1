# Hability — Design system

> **En vigueur depuis le 28 décembre 2026 (COL10).** Les maquettes mobiles
> « Hability-mobile » font foi pour l'apparence et sont appliquées dans l'application ;
> les règles métier restent celles de `docs/HABILITY-01` à `06`. Décisions de
> l'utilisateur : bouton Créer **bleu nuit** `#0A1240` (annule le jaune COL09),
> **un seul thème, clair** (D-DS06 et le réglage « Apparence » sont abandonnés), fonctions
> absentes des maquettes conservées dans le nouveau style. Les valeurs livrées sont dans
> [tokens.css](tokens.css) et [base.css](base.css). Ce qui suit reste utile pour les
> principes ; là où il parle de jaune ou de thème sombre, cette note prévaut.

**Version :** 0.1 — proposition consolidée, 26 décembre 2026  
**Statut :** direction et arbitrages D-DS01 à D-DS06 acceptés ; COL01 à COL07 révisés par COL08 (dernière maquette : création bleu nuit, 26 décembre 2026). Section 02 : arbitrages F01–F07 retenus le 27 décembre 2026 d'après la confirmation de correction de l'utilisateur ; section 03 (S01–S07) retenue le 27 décembre 2026 ; section 04A (CA01–CA07) clôturée côté conception le 27 décembre 2026 ; section 04B (CT01–CT05) retenue le 27 décembre 2026 ; finalisation des maquettes restantes en cours. Aucun changement dans l'application active.  
**Périmètre :** interface PWA mobile, tablette et ordinateur ; Habitudes, Objectifs, Tâches, Aujourd'hui, Progression, Profil/Réglages et Espace privé.

Ce document complète les six spécifications fonctionnelles de `docs/`. En cas de divergence entre une maquette et une règle métier validée, la règle métier prime. Les sources de recherche et la couverture du catalogue Tekiyo sont dans [HABILITY-Recherche-UX.md](HABILITY-Recherche-UX.md). Les jetons CSS proposés sont dans [hability-v0.1.tokens.css](hability-v0.1.tokens.css), non importés dans l'application.

## 1. Direction produit et principes

Hability accompagne un grand public qui souhaite développer des habitudes et atteindre des objectifs personnels. Les tâches ponctuelles restent un outil auxiliaire, pas une seconde application de gestion de projet.

**Promesse :** « À force, capable. » Le geste répété devient une capacité. L'identité combine un mot-symbole qui s'élargit et des marches ascendantes. L'interface est minimaliste, mais pas neutralisée : elle associe clarté fonctionnelle et personnalité graphique.

| ID | Principe | Conséquence concrète |
|---|---|---|
| DS01 | Agir avant de consulter | Aujourd'hui privilégie la prochaine action, pas les graphiques ni les badges. |
| DS02 | Peu d'éléments, beaucoup de sens | Supprimer ornements, titres redondants, légendes et cartes inutiles ; conserver les indications nécessaires à la compréhension. |
| DS03 | Une hiérarchie explicite | Une action principale par contexte ; les contrôles répétés restent accessibles sans concurrencer la création globale. |
| DS04 | Reconnaître plutôt que mémoriser | Libellés familiers, états lisibles, accès directs aux actions fréquentes, options avancées au second niveau. |
| DS05 | La couleur a un rôle | Ni décoration arbitraire, ni unique canal d'information. |
| DS06 | Encourager sans culpabiliser | Régularité, progrès réalisé, correction et reprise avant les records ; aucun score global, aucun nudging manipulateur. |
| DS07 | Des contrôles honnêtes et réversibles | Décrire la conséquence, confirmer les opérations irréversibles, offrir une correction fiable pour les actions ordinaires. |
| DS08 | Cohérence inclusive | Même vocabulaire et mêmes comportements sur tous les écrans ; navigation clavier, tactile, zoom et mouvement réduit. |
| DS09 | Construire hors ligne et en privé | Aucune dépendance réseau pour les ressources de l'interface ; aucun indice privé hors coffre. |
| DS10 | Vérifier plutôt que présumer | Tests de compréhension et d'usage ; une préférence esthétique n'est pas une preuve d'efficacité. |

## 2. Les fondamentaux de marque

### 2.1 Logo

Utiliser exclusivement les trois SVG fournis : `hability-logo-blanc.svg`, `hability-logo-bleu.svg`, `hability-logo-nuit.svg`. Les WEBP servent de référence ou d'export si nécessaire. Ne pas retaper le mot pour reconstituer le logo, étirer, rogner, modifier ses proportions ou ajouter une ombre. Blanc sur bleu élan ou nuit ; bleu ou nuit sur fond clair. Proposer une hauteur d'interface de 24–32 px, à vérifier à taille réelle ; protéger la lisibilité avec au moins 8 px de marge libre autour. Le favicon et les icônes PWA nécessitent une variante carrée à concevoir, non créée ici.

### 2.2 Palette — couleurs fournies, rôles normatifs

| Nom | Valeur | Rôle | Texte associé |
|---|---|---|---|
| Bleu élan | `#1B3DF2` | Marque, navigation active, lien, validation, action principale et sélection | Blanc |
| Vert acquis | `#2FE38C` | Réalisation confirmée, portion réellement accomplie | Bleu nuit |
| Rose déclic | `#DB0F5C` | Identité de marque et communication uniquement ; hors contrôles fonctionnels | Blanc |
| Bleu nuit | `#0A1240` | Texte principal, cartes d'objectifs, déclencheur de création globale | Blanc sur nuit |
| Bleu air | `#EBEFFF` | Fond d'écran clair | Bleu nuit |
| Blanc | `#FFFFFF` | Surfaces, cartes et panneaux | Bleu nuit |

Secondaires fournis : texte secondaire `#4A5280`, sur bleu `#D5DCFF`, sur nuit `#BAC5FF`, ancien retard `#C70A50` (référence historique, non utilisé pour signaler une échéance ordinaire), marches vides décoratives sur bleu `#4A66FF`, sur nuit `#2E3A7D`. Ne pas utiliser les deux derniers comme seul contour informatif. Pour une marche informative, proposition de contour `#A8B5FF` sur bleu (3,58:1) et `#6979BB` sur nuit (4,31:1). Bordure de contrôle proposée `#6571A5` sur clair. Erreur/destruction : `#B3263E` sur fond clair ; le Rose déclic reste hors contrôles fonctionnels. Les retards et absences sont indiqués par un texte neutre, et les actions de correction/rattrapage suivent la hiérarchie habituelle. Les couleurs de catégories personnelles peuvent être des données utilisateur, mais ne doivent jamais masquer l'état métier ; préférer une petite pastille ou icône séparée, avec libellé.

**Règle :** une palette vive appelle du calme dans la composition. Les grandes surfaces restent bleu air/blanc ; réserver le bleu nuit à la création mise en avant dans la hiérarchie des actions, le bleu élan aux structures de marque et aux validations, le vert au réalisé, le rouge fonctionnel aux erreurs/destructions. Rose en communication seulement, sans décoration imposée dans le suivi quotidien. Pas de dégradé, de verre translucide décoratif, d'ombre répétée ou de couleurs supplémentaires sans besoin démontré. Les cartes d'objectif nuit constituent une exception identifiable à la neutralité des surfaces. Le dosage 60/30/10 de la planche de recherche est un repère visuel, non une contrainte de surface mesurée. Ne pas introduire de carte d'objectif rose fonctionnelle tant que cette variante n'a pas été discutée.

### 2.3 Contraste vérifié par calcul sRGB (pas une certification)

| Association | Rapport |
|---|---:|
| Nuit / air | 15,61:1 |
| Nuit / vert | 10,64:1 |
| Blanc / élan | 7,01:1 |
| Blanc / nuit | 17,90:1 |
| Nuit / élan | 2,55:1 — contour clair recommandé sur le rail bleu |
| Blanc / création survolée et pressée (dérivés sRGB) | 15,74:1 et 13,54:1 |
| Blanc / rose (communication) | 4,96:1 |
| Secondaire / air | 6,52:1 |
| Ancien texte retard / air (historique) | 5,11:1 |
| Blanc / rouge fonctionnel | 6,43:1 |
| Texte sur bleu / élan | 5,18:1 |
| Blanc / vert | 1,68:1 — interdit pour le texte |
| Marches vides fournies / élan et nuit | 1,55:1 et 1,72:1 — décoratives uniquement ou contour renforcé |

Cible WCAG 2.2 AA : texte normal 4,5:1, grand texte 3:1, information graphique et contours nécessaires 3:1 contre le voisinage pertinent. Vérifier les couleurs composées, les états interactifs, les valeurs d'opacité et le focus sur chaque surface. Un état désactivé doit rester identifiable sans reposer uniquement sur une diminution d'opacité. Aucun état métier ne dépend uniquement de la couleur.

### 2.4 Typographie

Une seule famille : **Archivo variable**, largeur disponible 62–125 %, poids 400–800 dans le CSS fourni. Les titres larges renforcent la marque ; les corps restent à largeur normale. Le logo est un asset distinct. Chiffres tabulaires pour compteurs, durées, axes et valeurs comparables (`font-variant-numeric: tabular-nums`), vérifier les glyphes dans la police réellement embarquée. Héberger localement les WOFF2 et la licence, avec variantes nécessaires au français ; ne pas reprendre l'import Google Fonts distant du fichier fourni. Fallback système, `font-display: swap`. Aucun chiffre ne doit sauter horizontalement pendant le chrono.

Échelle proposée (px équivalents, implémenter en rem ; line-height sans unité) :

| Rôle | Corps / interligne | Graisse | Largeur |
|---|---|---:|---:|
| Affichage, salutation | 32–40 / 1,1 | 750 | 125 % |
| Titre de page | 28 / 1,2 | 750 | 125 % |
| Titre de section | 22 / 1,25 | 700 | 110–125 % |
| Titre de ligne/carte | 16–18 / 1,35 | 600–700 | 100 % |
| Corps et saisie | 16 / 1,5 | 400 | 100 % |
| Libellé secondaire | 14 / 1,45 | 400–600 | 100 % |
| Légende courte | 12 / 1,4 | 500 | 100 % |
| Grand compteur | 36–48 / 1,05 | 750 | 100–125 % |

Plancher courant 14 px ; 12 px uniquement pour les légendes non essentielles, jamais pour une action principale. Champs tactiles 16 px minimum. Alignement à gauche ; pas de tout-majuscules prolongées, de centrage systématique ni de texte tronqué qui perd une valeur importante. Adapter les titres larges et le retour à la ligne à 320 px et au zoom. Pas de taille forcée en px empêchant le redimensionnement.

### 2.5 Ajouts du 29 décembre 2026

- **Couleur de catégorie :** pastille arrondie derrière l'icône, une teinte par catégorie (`src/constants/categoryColors.ts`). Elle ne dit jamais l'état ; un liseré blanc la détache du vert de progression.
- **Barre mobile :** flottante, sur un voile givré de la couleur de la page (`.voile-nav`) ; le texte s'efface avant de passer dessous.
- **Minuteur :** au centre, au premier plan, page floutée derrière.

## 3. Composition et système spatial

### 3.1 Espacements et formes

Échelle recommandée : 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 px. Départ sur grille de 4 px ; employer 8 px dans la majorité des relations. Éviter les valeurs arbitraires par écran. Le groupement exprime les relations : 4–8 px entre titre et valeur, 8–12 px entre lignes d'un groupe, 24–32 px entre sections. Les séparations fonctionnelles peuvent utiliser une bordure légère ; ne pas entourer chaque texte d'une carte.

| Jeton | Valeur | Rôle |
|---|---:|---|
| mark | 4 px | Cases de graphique / repères |
| control | 12 px | Champ, bouton compact |
| line | 20 px | Lignes Habitudes |
| card | 24 px | Cartes et menus |
| panel | 32 px | Panneaux / feuilles |
| pill | 999 px | Avatar, bouton d'action circulaire, sélection en capsule |

Les rayons 20/24/32 proviennent de la maquette ; 4/12/pill sont proposés. Dans les éléments imbriqués, ajuster le rayon interne à la distance au bord (ex. 24 − 8 = 16 px si concentrique), sans multiplier les variantes métier. Une forme arrondie ne prouve pas qu'un produit est plus simple ou approprié au public.

Ombres : zéro sur les cartes ordinaires ; légère élévation uniquement pour un panneau flottant ou la navigation si nécessaire pour la séparation. Bordure fonctionnelle préférée à l'ombre. Pas de décor supplémentaire destiné à remplir du vide.

### 3.2 Responsive

| Largeur de départ proposée | Composition |
|---|---|
| 320–599 px | Une colonne ; marge 16–20 px ; en-tête compact ; navigation basse + création ; contenu atteint par défilement vertical. |
| 600–1023 px | Une ou deux colonnes selon la place réelle ; marge 24 px ; navigation basse ou latérale uniquement si libellés et contenu tiennent. |
| ≥ 1024 px | Rail latéral d'environ 220–256 px, en-tête compact, grille Habitudes/Tâches, objectifs sur deux colonnes ; marge 24–32 px. |

Ce sont des points de départ, pas une règle fondée sur le modèle d'appareil. Largeurs minimales souples (`min-width:0`), hauteur en `dvh` avec repli ; une seule zone de défilement principale, `min-height:0` dans une chaîne flex. Ne pas masquer le défilement sur ordinateur. Les contrôles fixes doivent respecter `env(safe-area-inset-bottom)` et laisser une marge de contenu au moins égale à la hauteur de navigation et à son espacement. Aucun contenu ni focus masqué par la navigation. Le passage de colonne conserve l'ordre logique et les mêmes données.

### 3.3 Navigation et priorités

- Trois destinations principales avec icône et texte : **Aujourd'hui, Objectifs, Progression**. Ne pas ajouter d'onglets Habitudes ou Tâches. Indiquer la destination active par surface, texte et état accessible (`aria-current`).
- Bouton « Créer » (icône + avec nom accessible) : bleu nuit, texte/icône blanc. Sur téléphone, carré arrondi dans la zone basse (56–64 px, rayon 20 px proposés à confirmer), sans masquer le contenu ; ordinateur dans le rail. Sur rail bleu, contour clair recommandé dès le repos et conservé au survol/appui, indépendamment du mode contraste renforcé. Le menu propose Habitude, Objectif, Tâche, avec pictogrammes nuit/blanc selon la dernière orientation ; prévoir un nom accessible pour le plus mobile. Une action contextuelle « Ajouter une tâche » reste directe, généralement bleue ou textuelle ; la confirmation « Enregistrer » reste bleue.
- Menu personnel via avatar/initiales : Mon profil, Espace privé, Réglages. Ni statut du coffre, ni compte réseau obligatoire, ni déconnexion sans compte. Entrée identique, coffre configuré ou non.
- Maintenant et historique : la date est lisible et permet de retrouver une journée ; toute correction d'une date ancienne identifie cette date. Retour visible sur les écrans secondaires ; les actions fréquentes ne dépendent ni d'un geste caché ni du survol.

## 4. Bibliothèque de composants (contrats)

Définir des composants par fonction, pas par page. Une variante n'existe que si le comportement ou la hiérarchie l'exige. Les dimensions sont des cibles à prototyper avec textes longs.

| Composant | Variantes / dimensions | Règles d'utilisation |
|---|---|---|
| Button | création nuit, principal bleu (validation), secondaire contour, tertiaire texte, destructif rouge ; min 44 × 44 px ; hauteur 44–48 px | Cinq variantes visuelles, un seul composant ; verbe explicite ; une priorité par contexte ; états repos, survol, focus, pressé, en cours, désactivé. Le vert reste un état acquis, non un bouton de création. |
| IconButton | 44 × 44 px, glyphe 20–24 px | Nom accessible et infobulle au besoin ; pas de libellé caché pour une action ambiguë ; pas d'icône purement décorative répétée. |
| Field / NumberInput | hauteur ≥48 px, rayon 12, padding horizontal 16 px ; label 14 px, saisie 16 px, aide/erreur 14 px sous le champ | Unité et validation selon métier, clavier approprié ; label permanent, valeur conservée après erreur ; résumé de phrase modifiable et options repliées. Voir F01–F07 dans HABILITY-Composants-Elementaires.md. |
| Checkbox / Radio / Switch | cible 44 px, glyphe 20–24 px ; cases et choix exclusifs distincts | Checkbox = sélection ou tâche réalisée ; switch = préférence immédiate ; radio = choix exclusif. Focus visible. |
| Link / SectionAction | lien textuel bleu, action Gérer/Tout voir | Zone suffisante et libellé précis ; distinguer navigation d'une commande modifiant les données. |
| HabitRow | min 64 px, rayon 20 ; icône optionnelle, texte et valeur, action à droite | Accès au détail distinct de l'action rapide ; variante A : remplissage vert continu proportionnel à la réalisation enregistrée, plafonné à 100 % ; état et action ne se confondent pas. Pas de hauteur fixe si texte long. |
| TaskRow / TaskList | liste blanche groupée, rayon 20 ; ligne min 48–56 px extensible, case 24 px/rayon 6, zone tactile ≥44 px, titre 16 px, date 14 px | Case à gauche : terminer/rouvrir ; reste de la ligne : détail. Retard neutre « Prévue hier », correction et reprogrammation accessibles. Pas de remplissage vert de la ligne entière ; case verte pour réalisation confirmée. |
| GoalCard | rayon 24, nuit, titre, valeur/cible et indicateur de progrès | Pas de graphique factice ni de prévision inventée ; ouverture du détail ; valeur inconnue explicite. |
| ProgressIndicator | barre/segments/marches + valeur textuelle | Choisir selon tâche : parts exactes pour quota/objectif, série temporelle avec axes pour historique. Jamais confondre progression et fréquence. |
| SectionHeader / Summary | titre + action secondaire ; compteur éventuel | Un seul titre ; pas de décor numérique ni de sous-titre redondant ; ne pas mélanger les dénominateurs. |
| BottomNavigation / Sidebar | trois entrées + création distincte | Focus, sélection et retour cohérents ; avatar distinct ; aucun recouvrement du contenu. |
| Menu / Sheet / Dialog | carte menu ; feuille 32 px ; dialogue centré ordinateur | Focus initial, fermeture visible, Échap, retour focus ; arrière-plan inerte si modal. Feuille défilante à hauteur disponible ; avertir si brouillon perdu. |
| Snackbar / InlineFeedback | succès bref, erreur durable, action Annuler quand possible | Un retour visuel et accessible au bon endroit ; ne pas employer un toast comme seule voie de correction ; aucun faux succès avant écriture confirmée. |
| Empty / Loading / Error | texte utile et action contextualisée | Distinguer chargement, absence de données, absence d'éléments dus, erreur et données historiques incomplètes ; ne pas afficher un faux zéro ou faux état vide. |
| DateNavigator / Filter | date, précédent/suivant lorsque pertinent, filtres explicites | Afficher le contexte temporel et le périmètre ; filtres n'altèrent pas les données ni les compteurs totaux. |

**Iconographie :** conserver le kit `src/components/ui/Icon.tsx` s'il couvre les besoins, vérifier sa cohérence et les licences avant remplacement. Une famille de pictogrammes monolignes homogènes, trait 1,8–2 px, grille 24 px. Une icône seule est réservée aux actions familières avec nom accessible. Utiliser conjointement le texte pour les fonctions importantes (profil, navigation, création, confidentialité, suppression).

## 5. États métier et langage visuel

| État | Rendu et formulation |
|---|---|
| À réaliser | Surface blanche, valeur réelle et action disponible ; « 0/20 pages ». |
| Partiel | Remplissage vert continu proportionnel (variante A), valeur exacte, reste « Encore 8 pages ». Pas de coche de réussite. |
| Réalisé | Valeur/cible confirmée + coche distincte, vert acquis ; possibilité de corriger. |
| Supplémentaire | Cible atteinte, valeur réelle ou bonus indiqué ; pas de taux de régularité >100 %. |
| Quota hebdo/mensuel | « 2/3 jours cette semaine » ; cible civile applicable (S01, plafond mensuel) et ajustement P-05 explicités ; action adaptée au mode et aucune obligation quotidienne inventée. Plusieurs séances le même jour ne valent qu'une journée qualifiée. |
| Non prévu | « Non prévu » au besoin dans historique, neutre ; pas noté comme échec. |
| Ignoré volontairement | Texte explicite « Ignoré », aucun vert de réussite ; conséquence selon la règle métier. |
| En pause | Icône pause + libellé ; aucune obligation pour la pause ; actions de reprise dans la vue appropriée. |
| Manqué | Historique factuel, « Non réalisé » plutôt qu'un jugement ; action de correction si autorisée. |
| Inconnu / non évaluable | « Données insuffisantes » / « Période non évaluable » ; jamais 0 % inventé. |
| En attente / erreur d'enregistrement | Indication distincte ; garder la valeur précédente ou signaler le provisoire ; réessayer ou corriger sans double comptage. |

Les six spécifications définissent la signification des états. Les couleurs et libellés ne changent pas les calculs. Pour `Aujourd'hui` : 1/3 occurrences fixes si trois sont réellement attendues, quota de sport séparé 2/3 semaine, 2 tâches à faire et 1 terminée aujourd'hui. Aucun agrégat de ces trois n'est un score personnel.

### 5.1 Quatre modes de suivi et correction

Préserver les quatre modes définis dans HABILITY-01 : validation simple (fait/non fait), quantité (valeur + unité, incrément rapide), durée (chronomètre et saisie manuelle), routine (liste des étapes attendues, état n/m, toutes les étapes requises pour valider). L'incrément rapide est un raccourci et non la seule façon d'entrer une valeur. Le détail ou une feuille donne accès à la quantité exacte, à la date, à la correction et à l'annulation. Un seul chrono ouvert même en pause ; pause, reprise et arrêt identifiables. Une action ne signifie pas réussite tant que la cible et l'enregistrement ne sont pas confirmés. Ne jamais révéler un chrono privé dans l'interface ordinaire.

#### 5.1.1 Section 04A — arbitrages de conception retenus

| ID | Décision |
|---|---|
| CA01 | Variante A exclusivement : remplissage vert continu, plafonné à 100 %, sans graduations ni barre alternative ; valeur et statut explicites, bleu nuit sur blanc/vert. La comparaison A/B est une archive de recherche. |
| CA02 | L'action reste adaptée au mode après réussite : raccourci de quantité, chrono/saisie, accès aux étapes ; conserver le surplus enregistré, sans gonfler la régularité. |
| CA03 | Pour un quota flexible, remplissage = progression de la période ; coche = réalisation effective d'aujourd'hui. Afficher le quota applicable (S01, P-05), le contexte du jour et le bonus sans inventer d'obligation quotidienne. |
| CA04 | Afficher la dernière valeur enregistrée et conserver la saisie en attente ; réessai idempotent. Erreur de stockage locale, pas de message de connexion par défaut ; « Espace de stockage insuffisant » uniquement si la cause est connue, avec une marche à suivre non destructive. |
| CA05 | Chronomètre développé dans la carte : temps enregistré distinct de la session ouverte ; pause, reprise, arrêt et annulation confirmée de la session non créditée. En cas de changement de chrono, enregistrer la session précédente avant de démarrer la suivante ; si échec, ne pas démarrer. Respecter PRIV-H05/H06/H07 : aucun indice de session privée dans l'espace ordinaire ; avant retour volontaire, terminer/annuler, ou récupération chiffrée lors du verrouillage forcé selon stratégie à valider. |
| CA06 | Détail : total du jour (saisie exacte, manuelle pour durée), note repliée, Enregistrer, Annuler, accès Paramètres pour le raccourci. Distinguer fermeture, annulation de la dernière action et effacement de la saisie du jour. Validation/dévalidation globale en un geste pour Fait/non fait uniquement ; quantité, durée et routine corrigées au niveau des valeurs/étapes (annulation du dernier ajout réversible possible). Éviter le double crédit en présence d'un chrono actif. |
| CA07 | Carte commune, hauteur min. 64 px extensible, rayon 20 px, action ≥44 px. Une colonne mobile ; deux possibles sur ordinateur si intitulés et actions restent lisibles. Harmonisation des cartes Aujourd'hui sans toucher aux tâches, objectifs ou navigation. |

Les captures initiales ont été examinées ; la finalisation et l'harmonisation sont rapportées/proposées dans l'échange utilisateur, et l'utilisateur a demandé de passer à 04B. Les planches corrigées et le ZIP externe n'ont pas été fournis pour vérification indépendante ; validation de direction, pas de certification des maquettes ou du code. Les cas chrono, stockage, lecteur d'écran, cibles tactiles, reflow et intégrité restent à tester.

#### 5.1.2 Section 04B — arbitrages de conception retenus

Liste de tâches compacte dans un conteneur blanc, création rapide locale, note facultative repliée, choix de date selon S05. Aucune nouvelle fonction de gestion de projets.

| ID | Décision |
|---|---|
| CT01 | Lien « Voir l'historique » dans Toutes les tâches pour retrouver les réalisations antérieures ; pas de nouvel onglet principal. |
| CT02 | Distinguer absence de tâche ouverte et toutes les tâches du jour terminées ; messages explicitement limités aux tâches et jamais à toutes les activités de développement personnel. |
| CT03 | Terminées aujourd'hui : groupe repliable, ouvert par défaut jusqu'à trois éléments, replié au-delà à l'ouverture ; respecter le choix pendant la consultation et ne pas refermer en cours d'interaction. |
| CT04 | Création rapide depuis Aujourd'hui : date du jour ; depuis Toutes les tâches : Sans date par défaut, valeur annoncée avant enregistrement. Possibilité de reprogrammer explicitement ; pas de report automatique. |
| CT05 | Conserver l'état précédemment enregistré jusqu'à confirmation locale ; erreur et réessai sans double comptage. Confirmation de suppression d'une tâche réalisée avec retrait de l'historique et des compteurs concernés. |
    
L'utilisateur indique pouvoir clôturer rapidement le design après l'examen de la section 04B. Décisions de conception retenues ; les corrections des maquettes externes restent à vérifier lors de la revue finale. Aucun changement de production.

### 5.2 Marches — règles de représentation

Les marches expriment un avancement **mesuré**, pas une hausse dans le temps. Les séparer des graphiques temporels. Un segment représente une fraction déclarée (par exemple 10 segments de 10 %), avec fraction partielle si la cible n'est pas un multiple exact ; `375/1000` = 37,5 %. Pour un quota discret, une marche peut correspondre à un jour/séance si le nombre est raisonnable. Les marches ascendantes ont une surface inégale et peuvent donc fausser une lecture par aire : toujours afficher numérateur/dénominateur, ne pas utiliser leur surface comme seule encodage ; si la comparaison précise est l'objectif, préférer une barre linéaire ou des segments égaux. Pas de fausse tendance. Limiter les marches de marque à la synthèse et aux objectifs ; pas partout.

## 6. Patterns transversaux

**Créer.** Choix global en trois catégories et raccourcis contextuels. Formulaire rapide → aperçu de l'interprétation de la phrase → confirmation modifiable → options avancées. Les réglages initiaux sont visibles et réversibles ; ne pas activer un rappel sans choix approprié. Une habitude, un objectif et une tâche restent distincts.

**Suivre.** Action répétée immédiate, retour d'enregistrement explicite, possibilité d'annulation fiable ; correction historique accessible après disparition du retour temporaire. Une réalisation supplémentaire est valorisée sans modifier artificiellement la régularité.

**Gérer.** Archive réversible séparée de la suppression définitive. Confirmation explicite si effacement de données ; expliquer les conséquences sur l'historique et objectifs liés conformément aux spécifications. Pause, reprise, fin et archivage ne sont pas des erreurs.

**Progression.** Régularité avant série ; séries et badges secondaires ; reprendre après une interruption sans message culpabilisant. Graphiques légendés, période et dénominateur visibles. Afficher les exclusions et l'incomplétude dans le détail. Aucun objectif de temps passé dans l'app ni mécanisme d'engagement artificiel.

**Privé.** Accès volontaire via menu personnel ; porte d'accès dédiée. Pas de donnée, compteur, état, titre, notification ou indice privé en dehors du périmètre autorisé. L'état visuel ne remplace jamais l'authentification ni le chiffrement. Aucun besoin de compte réseau. Restaurer une session publique sans exposer un brouillon privé ; voir HABILITY-06.

**Interruption.** Préserver le contexte et les brouillons réellement sauvegardés ; reprendre le bon objet sans réexécuter l'action. Afficher l'état exact de l'enregistrement local ; un retour « enregistré » n'est pas une promesse de sauvegarde externe.

## 7. Mouvement et feedback

L'interface est immobile par défaut. Une transition a une fonction : orienter (ouverture de feuille), confirmer un changement (progression), conserver l'identité d'un objet (déplacement). Pas d'animation de titre, fond, compteur ou graphique en boucle, ni confettis systématiques. Propositions : 120 ms pour pression/feedback, 180 ms pour progression/état, 240 ms pour feuille ; courbe `cubic-bezier(0.2,0,0,1)` déjà présente dans l'ancien système. Une action suivante interrompt proprement la transition ; le focus et la donnée suivent l'état réel. `prefers-reduced-motion` donne les mêmes informations et actions sans trajectoire. Les valeurs de durée ne sont pas des résultats scientifiques.

## 8. Contenu et ton

Français clair, tutoiement chaleureux cohérent avec « Que veux-tu ajouter ? ». Libellés actionnables : « Ajouter une tâche », « Mettre en pause », « Corriger », « Reprendre », « Enregistrer ». Choisir les mots du public plutôt que les termes de base de données. Retards et absences restent factuels : « Prévue hier », « Non réalisé », « Tu peux reprendre aujourd'hui » ; éviter « Échec ! », « Tu as perdu ta série », « Ne gâche pas ton progrès ». Pas d'étoiles, emojis décoratifs, récompenses aléatoires, badges fictifs ou slogans répétés partout. Erreurs précises et solution proche de l'action, sans jargon ni code technique. Traductions futures : tester les libellés longs, formats de dates, nombres et unités localisés.

## 9. Accessibilité et critères de qualité

- Cible WCAG 2.2 AA pour les parcours complets ; pas de déclaration de conformité avant tests. Les seuils s'appliquent selon les critères et exceptions normatifs.
- Cibles tactiles de produit ≥44 × 44 px, au-delà du minimum WCAG 2.2 AA de 24 × 24 px sous ses conditions ; glyphe plus petit que cible. Ne pas réduire la cible pour obtenir un aspect minimal. Alternative aux gestes de glissement et de réorganisation.
- HTML sémantique, focus de 2 px contrasté (3 px pour les champs, F07) avec décalage de 2 px (adapter au fond), ordre clavier logique, rétablissement du focus, dialogues sans piège ; zone focus non masquée même sous clavier virtuel/navigation fixe.
- Labels programmatiques, états annoncés (`aria-pressed`, `aria-current`, checkbox native selon cas), retours `aria-live` adaptés sans répétition excessive du chrono. Annoncer les résultats et erreurs, pas uniquement l'animation.
- Vérifier zoom 200 %, reflow 320 CSS px, espacement textuel personnalisé, contraste, interaction sans couleur, mouvement réduit, lecteur d'écran, clavier et tactile. Éviter le défilement horizontal hors visualisations intrinsèquement nécessaires, et prévoir alternative textuelle.
- Performances : ressources locales, une famille de police, images/logos optimisés, pas de dépendance visuelle externe, pas de chargement bloquant de toutes les sections. Vérifier avec réseau coupé après installation et reconstruction du cache.

## 10. Écrans — application du système, non maquettes finales

| Écran | À conserver / privilégier | À éviter |
|---|---|---|
| Aujourd'hui | En-tête bleu raccourci, date, compteurs distincts, habitudes compactes, tâches directes, objectifs choisis (proposition ≤2 visibles) | En-tête surdimensionné, quota mélangé, footer qui cache des lignes. |
| Habitudes / Gérer | Liste simple, état et détail ; filtres seulement nécessaires ; édition, pause et archive secondaires | Répliquer une deuxième page d'action quotidienne. |
| Objectifs | Cartes nuit pour l'aperçu, détails structurés selon la méthode réelle ; action suivante claire | Toutes les cartes nuit même sur un écran dense, fausses prévisions, étapes artificielles. |
| Tâches | Checklist légère, date ou échéance quand utile, ajout direct | Projets, kanban ou catégories obligatoires non prévus. |
| Progression | Synthèse lisible, période, régularité et historique ; séries/badges plus bas | Score universel, graphique sans axes ni données, célébration permanente. |
| Profil / Réglages / Privé | Menu personnel discret, paramètres regroupés, porte d'accès privée | Statut du coffre sur l'accueil, fuite indirecte de données. |

## 11. Architecture des jetons et intégration (ultérieure)

Ressources → primitives (`--hb-brand-*`) → jetons sémantiques (`--hb-bg`, `--hb-text`, `--hb-action-*`) → composants Tailwind/React → patterns et écrans. Chaque composant consomme un rôle plutôt qu'un code couleur brut. Une couleur d'habitude personnalisée reste une donnée, hors jetons. Les alias existants `--color-frame`, `--color-surface`, etc. peuvent être mappés lors de la migration, après inventaire des usages ; éviter un remplacement aveugle. `hability-v0.1.tokens.css` est un candidat isolé, pas la feuille Tailwind de production.

Constat local : `src/index.css` importe `design-system/tokens.css` et `base.css` ; Tailwind v4, React et Vite sont déjà en place. L'ancien système possède des règles utiles de clavier, mouvement réduit, focus, taille tactile, défilement et polices auto-hébergées. Il emploie une autre palette, DM Sans et deux thèmes. Ne pas écraser ces fichiers ni modifier l'ancien composant de logo avant la migration. Inventorier `src/components/ui/` (Icon, Sheet, ConfirmDialog, NumberInput, NoticeBar, etc.), réemployer les comportements testés, ajouter uniquement les composants manquants. L'ancienne référence contient des contradictions avec la nouvelle identité ; ce fichier est la référence candidate pour le futur, et l'ancien reste celle du code actif. 

Le mode sombre est un existant à préserver. La maquette ne fournit qu'un thème clair : définir et vérifier un thème sombre cohérent avec la palette sans inverser mécaniquement les couleurs ni retirer le réglage. Aucun thème sombre officiel n'est revendiqué ici. Importer les SVG et Archivo localement à l'étape d'intégration ; contrôler disponibilité, licence et couverture du cache PWA.

## 12. Validation et gouvernance

### 12.1 Plans de test à mettre en œuvre

| ID | Scénario | Critère d'acceptation proposé |
|---|---|---|
| DS-T01 | Consultation au premier lancement | Identifier les trois catégories et la prochaine action ; aucun score global ambigu. |
| DS-T02 | Créer habitude/objectif/tâche | Choisir la bonne catégorie et modifier les paramètres interprétés sans erreur ni recherche dans les réglages. |
| DS-T03 | Renseigner 12/20 pages puis corriger | Distinguer partiel/réalisé, saisir quantité exacte et annuler ; pas de double comptage. |
| DS-T04 | Quota 2/3 et journée sans occurrence fixe | Lire la bonne période, ne pas confondre avec échec quotidien ; dénominateur intelligible. |
| DS-T05 | Reprendre après absence/pause | Trouver la prochaine action ; aucun message qui efface les progrès précédents. |
| DS-T06 | Créer une tâche en déplacement | Ajout rapide accessible, navigation ne masque pas la liste ; clavier virtuel et safe area corrects. |
| DS-T07 | Ouvrir espace privé | Deux actions, entrée identique avant/après configuration ; aucun indice privé sur public, y compris restauration et chrono. |
| DS-T08 | Suppression / archive | Comprendre la différence et les conséquences, annulation possible pour opération réversible. |
| DS-T09 | Contraste, zoom, clavier, lecteur d'écran | Relevés et résultats réels des scénarios, aucune information dépendante uniquement de couleur/mouvement. |
| DS-T10 | Interruption, réseau coupé, changement de taille | Pas de perte silencieuse ni de faux retour de succès ; mêmes données ; ressources essentielles locales. |
| DS-T11 | Comparer march(es) vs barre | Mesurer compréhension de 37,5 %, 3/8 et 2/3, exactitude et durée ; afficher la version la plus simple qui réussit. |
| DS-T12 | Navigation avec beaucoup d'éléments et noms longs | Zones tactiles intactes, ordre logique, aucun tronquage essentiel ; tester 320/390/768/1280 px. |

Procéder d'abord à des tests qualitatifs exploratoires avec plusieurs personnes de la cible, de niveaux numériques différents, puis approfondir selon les erreurs observées. Ne pas généraliser un gain chiffré à partir d'un petit échantillon. Mesurer réussite de tâche, erreurs, corrections, compréhension, temps, facilité perçue et reprise réelle plutôt que seuls clics, durée de session ou ouvertures. Conserver résultats négatifs et limites. Aucun test utilisateur ou audit technique de la nouvelle interface n'a été réalisé à ce stade.

### 12.2 Gouvernance minimale

Une seule source de vérité versionnée. Chaque composant documente rôle, anatomie, états, comportement, tokens, accessibilité, exemples à faire/éviter, tests. Une nouvelle variante justifie son besoin et son coût. Avant intégration : valider règles DS01–DS10, arbitrer les choix proposés, dessiner les états difficiles et le sombre, prototyper Aujourd'hui puis les autres écrans, tester et seulement alors migrer les jetons/composants. Pas de bibliothèque géante ni d'outillage Figma/Storybook obligatoire avant d'en avoir le besoin ; une galerie locale de composants peut suffire.

### 12.3 Décisions acceptées

Les six orientations ci-dessous ont été acceptées le 26 décembre 2026. Les valeurs et comportements détaillés seront vérifiés en prototype avant migration. Voir [Composants élémentaires](HABILITY-Composants-Elementaires.md).

| ID | Proposition |
|---|---|
| D-DS01 | Conserver l'identité et la palette, privilégier surfaces calmes et couleurs sémantiques ; variantes de contraste pour les rails informatifs. |
| D-DS02 | Adopter Archivo localement ; échelle typographique et spatiale proposée, contrôle des chiffres tabulaires. |
| D-DS03 | Préserver les rayons fournis, réduire la densité de marque, éviter l'ombre décorative et le mouvement superflu. |
| D-DS04 | Garder les marches comme signature d'avancement avec valeurs, comparer objectivement marches/barres en prototype. |
| D-DS05 | Appuyer l'accessibilité et le minimalisme fonctionnel sur les contrats et tests ci-dessus. |
| D-DS06 | Concevoir le mode sombre avant bascule globale ; réutiliser les comportements testés et migrer par étapes, sans changer le modèle métier. |

### 12.4. Arbitrages de couleur (COL01–COL09)

COL01 (révisé) : bleu pour validation et actions principales ; la création globale utilise le jaune (COL09). COL02 : vert exclusivement pour réalisation/progression. COL03 : rouge fonctionnel pour erreur et suppression irréversible. COL04 : Rose déclic conservé en communication, retiré des contrôles fonctionnels. COL05 : différencier les actions par texte, symbole, emplacement et hiérarchie, pas uniquement couleur. COL06 : retards et absences factuels et neutres, sans culpabilisation.

**COL07 (historique, remplacé par COL08) — Jaune étincelle `#FFE033` choisi par l'utilisateur**, à partir de sa planche « Archive · Choix du jaune@2x.webp » (26 décembre 2026). Remplace la proposition bleue pour le bouton de création. Les couleurs alternatives cyan et violet ne sont pas retenues. Texte/icône nuit : 13,60:1 ; jaune sur rail bleu : 5,33:1. Sur fond clair, la limite du bouton doit rester perceptible : tester un contour subtil mais suffisamment contrasté ; conserver le libellé ou le symbole + et un nom accessible. Le jaune ne sera pas réutilisé pour des avertissements, des retards, des sélections ou des résultats acquis dans Hability. Réserver sa forte présence visuelle à la création mise en avant ; correction et rattrapage restent des actions normales. La planche présente une simulation de daltonisme, pas une validation d'accessibilité pour toutes les personnes ou tous les états. Ce choix était celui de l'étape précédente ; il n'est plus applicable. Les autres propositions visuelles de la planche (notamment carte d'objectif rose et proportions 60/30/10) ne sont pas automatiquement validées.


**COL08 — Création bleu nuit, remplacé par COL09 pour la création (remplaçait COL07).** Le jaune disparaît des primitives actives et des composants. Entrée globale nuit/blanc, validation élan/blanc, résultats acquis verts, erreur/destruction rouge fonctionnel, lien/action contextuelle bleu. Le bleu nuit conserve également ses rôles de texte et de surface d'objectif : le symbole +, le libellé et la position identifient l'action. Carré arrondi mobile recommandé ; dimensions à vérifier à taille réelle. Sur rail élan, contour clair #D5DCFF (5,18:1 face au rail) recommandé par défaut, et focus distinct. Teintes proposées selon les mélanges sRGB indiqués dans la dernière maquette : 18 % d'élan au survol (#0D1A60), 36 % à l'appui (#102180). La lecture des deux captures Aujourd'hui confirme l'orientation, pas la totalité des états de la planche Boutons ni du ZIP externe, non fournis ici. La carte rose d'objectif sera évaluée dans sa section dédiée ; non adoptée implicitement par COL08.

**COL09 — Création en jaune étincelle, orientation en vigueur (28 décembre 2026, demande de l'utilisateur ; remplace COL08 pour la seule création).** Boutons Créer : fond `#FFE033`, texte et symbole nuit `#0A1240`, survol `#FFD500`, appui `#F2C200`. Contour nuit sur fond clair, jaune en thème sombre et sur le rail bleu. Le jaune reste réservé à la création ; les autres rôles de COL08 ne changent pas.
