# Hability — Composants élémentaires

**Version :** 0.1 — conception proposée, 26 décembre 2026  
**Dépendance :** [Design System](HABILITY-Design-System.md), orientations D-DS01 à D-DS06 acceptées.  
**Prototype :** [hability-elements.html](hability-elements.html), à ouvrir localement dans un navigateur ; interactions de démonstration, aucune donnée réelle.  
**Statut :** section 02 (F01–F07) clôturée côté conception le 27 décembre 2026, après confirmation de correction par l'utilisateur ; section 03 (S01–S07) retenue le 27 décembre 2026 ; section 04A (CA01–CA07) clôturée côté conception dans le Design System ; section 04B (CT01–CT05) retenue dans le Design System ; finalisation du design en cours. À valider techniquement avant intégration React/Tailwind. Thème clair ; mode sombre à traiter lors de l'étape dédiée.

**Limites du prototype :** il utilise volontairement une police système de secours, car Archivo variable n'est pas encore intégrée au projet ; les pictogrammes de la galerie sont illustratifs. Les styles d'interaction et les cinq fréquences sont montrés sans données réelles. Ce n'est pas un composant React de production.

## 1. Périmètre et objectifs

Définir le plus petit ensemble de briques nécessaires aux formulaires, aux actions et aux choix de Hability. Ne pas dupliquer les composants métier (HabitRow, TaskRow, GoalCard, chronomètre, routines) ni les panneaux de navigation ou le feedback global : ces contrats seront approfondis dans leurs étapes respectives. Chaque composant résout une interaction identifiable. Les règles de base et la nomenclature des jetons restent celles du Design System.

## 2. Règles communes

- Une action visible = un verbe et un résultat attendu ; ne pas ajouter de déclencheur décoratif. Un bouton déclenche une action ; un lien change la destination. Un élément sans interaction n'a pas d'affordance cliquable.
- Corps normal 16 px, poids 600 pour actions, interligne 1,25 ; texte d'aide 14/1,45. Pas de capitales forcées. Les dimensions ci-dessous sont des minima, pas des hauteurs fixes si le texte doit s'étendre. Valeurs en rem, cibles tactiles au moins 44 x 44 CSS px.
- Agrandir la zone de contact (label et contrôle ensemble) plutôt que l'icône. Espacement visuel 8 px entre contrôles voisins. Boutons pleine largeur sur téléphone lorsqu'ils valident un formulaire ; auto sur grand écran. Garder Annuler ou retour visible même dans un formulaire mobile.
- Focus visible 2 px (3 px pour les champs, F07), décalage 2 px, adapté au fond ; prévoir blanc sur bleu/nuit et bleu nuit sur clair. Aucun effet de survol indispensable. États clavier, toucher, pointeur et lecteur d'écran. À 320 CSS px et zoom 200 %, reflow, texte non tronqué et aucune perte d'action.
- Pression : variation de surface/contour immédiate ; éviter une réduction d'opacité générale qui fait passer le texte sous le contraste cible. Une légère animation uniquement si utile, 120–180 ms ; mouvement réduit sans perte d'information.
- Pas d'activation double sur une opération en cours. Attente communiquée avec `aria-busy`/statut, conserver un focus pertinent ; succès seulement après confirmation effective. `disabled` natif pour une action réellement indisponible, et expliquer la cause si elle n'est pas évidente. Ne pas confondre avec lecture seule.
- Une erreur utilise un message local, `aria-invalid`, une relation `aria-describedby`, un contour et éventuellement une icône ; la couleur n'est pas le seul signal. Conserver la valeur saisie ; aucune fausse valeur de réussite ou sauvegarde.
- Les couleurs vives appartiennent à des rôles (COL01–COL08) : bleu nuit = déclencheur de création globale (également texte et surface d'objectif), bleu = validation/action/navigation/choix, vert = résultat réellement acquis (pas un contrôle de choix), rouge fonctionnel = erreur/destruction. Le Rose déclic reste une couleur de communication, hors contrôles fonctionnels. Retards et absences sont indiqués par un texte neutre. Pour une case de tâche cochée, le vert est pertinent ; pour une case ordinaire d'option, le bleu est pertinent.

## 3. Inventaire minimal

| ID | Composant | Utilisation |
|---|---|---|
| EL01 | Button | Actions principales et secondaires, création, suppression. |
| EL02 | IconButton | Actions familières, navigation de retour, ajout/diminution. |
| EL03 | Link / TextAction | Navigation et actions contextuelles peu dominantes. |
| EL04 | Field + TextInput / Textarea | Saisie courte, notes et phrases de création. |
| EL05 | NumberInput | Quantité, durée ou seuil ; nombre + unité, raccourcis facultatifs. |
| EL06 | Checkbox | Choix multiples et tâche réalisée (variante métier). |
| EL07 | RadioGroup | Choix exclusif : fréquence, type, moment. |
| EL08 | Switch | Préférences immédiates, par exemple activation locale d'un rappel. |
| EL09 | Select | Choix dans une liste longue ou lorsque l'espace est limité. |
| EL10 | SegmentedControl | Deux à quatre options courtes, alternatives exclusives, états visibles. |
| EL11 | Chip | Filtre à bascule, suggestion ou choix court non obligatoire. |
| EL12 | Icon | Pictogramme sémantique, non interactif seul. |

## 4. Actions

### EL01 — Button

**Anatomie :** zone interactive, libellé, icône facultative (20 px), feedback d'opération. Min 44 px de haut ; 48 px par défaut sur mobile, 44 px compact. Largeur de contenu + 2 × 16 px (20 px sur bouton de création), gap 8 px ; radius 12 px. Pas de bouton pilule par défaut. Le plus nuit de la navigation basse est un carré arrondi (56–64 px, rayon 20 px proposés, à confirmer) ; sur rail bleu, bouton nuit avec icône et texte blancs et contour clair recommandé dès le repos.

| Variante | Fond / texte | Usage |
|---|---|---|
| création | Bleu nuit / blanc | Créer depuis l'entrée globale ; icône +. Sur rail bleu, contour clair recommandé (#D5DCFF), maintenu lors des interactions. Sur fond clair, pas de contour supplémentaire nécessaire. |
| principal | Bleu élan / blanc | Enregistrer, Valider, Continuer ; version inversée blanc/bleu sur fond bleu si nécessaire. |
| secondaire | Blanc / bleu nuit + bordure de contrôle | Annuler, action alternative ou modifier. |
| tertiaire | Transparent / bleu (soulignement quand nécessaire) | Action locale secondaire. Pas de fond supplémentaire. |
| destructif | Rouge fonctionnel / blanc | Confirmation d'une suppression irréversible ; action proposée avant confirmation reste secondaire. |

États : repos, hover (voile sombre sur fond plein, surface bleu air sur contour), pressé (variation de fond, sans déplacement), focus (anneau), indisponible (fond air, texte secondaire, bordure claire), attente (libellé « Enregistrement… », indicateur non exclusif, clic bloqué). Interdire les doubles boutons principaux de même priorité dans un groupe. Les cinq variantes fonctionnelles excluent le rose de marque ; « Terminé » est un état, pas une sixième variante de bouton. Rattrapage/correction : principal ou tertiaire selon contexte, pas de couleur spécifique. Exception création : le bleu nuit s'éclaircit au survol (18 % d'élan, #0D1A60) et à l'appui (36 %, #102180), avec texte blanc ; le contour sur le rail bleu est maintenu, le focus reste visible et distinct. Les captures Aujourd'hui ne montrent pas la planche complète des six états ; la galerie utilise des valeurs candidates.

Contrat React proposé : `Button(variant, size, type, leadingIcon?, trailingIcon?, loading?, disabled?, children, onClick?)` ; défaut `type="button"`, `type="submit"` explicite ; désactiver la réentrée côté métier. Ne pas encapsuler d'autres boutons ou liens. `IconButton` = même comportement, pas un moteur distinct de couleur.

### EL02 — IconButton

Zone 44 x 44 px min, glyphe 20–24 px, radius 12 px ; cercle 44 px lorsque le contexte le justifie (ex. contrôle de ligne d'habitude, à traiter plus tard). Version neutre transparente avec contour uniquement lorsqu'il faut identifier la cible. Label accessible obligatoire et info-bulle si signification non évidente sur ordinateur. Retour, plus, moins, fermer, modifier, menu. Éviter les actions difficiles à deviner, surtout suppression et changement de statut : les présenter avec texte. Ne pas utiliser `aria-pressed` sauf véritable bascule ; pour ouvrir une liste, `aria-expanded`.

### EL03 — Link / TextAction

Texte 14–16 px, poids 600, bleu sur fond clair, blanc ou texte sur bleu sur fond sombre de marque ; soulignement pour lien dans texte courant, pour action autonome compléter par contexte. Contrôle tactile 44 px par padding, sauf lien intégré à une phrase (ne pas casser le flux). Un lien utilise une destination et `<a href>` ; une commande `Tout sélectionner` utilise `button`. Pas d'ajout systématique de chevrons.

## 5. Saisie

### EL04 — Field / TextInput / Textarea

Anatomie : label visible (14 px/600), éventuel « facultatif », contrôle, aide ou erreur pertinente. 8 px sous le label, 4–8 px avant aide ou erreur, 24 px entre champs. Fond blanc, bordure 1 px `--hb-border`, rayon 12 px, hauteur ≥48 px (textarea ≥96 px, redimensionnable verticalement), padding horizontal 16 px, texte 16 px. Placeholder = exemple facultatif, jamais le seul label. Valeur saisie texte nuit ; placeholder secondaire lisible ; erreur avec texte précis (« Indique un nom. ») et bordure rouge. Focus de 3 px, écart de 2 px, distinct du survol, erreur préservée même pendant le focus ; lecture seule sélectionnable et copiable sans cadenas systématique, indisponible expliqué. Aide et erreur de 14 px sous le champ ; validation à la sortie du champ et à l'enregistrement, correction de l'erreur dès que la valeur devient valide.

Un unique `id` par champ (`useId` lorsque nécessaire) ; label `htmlFor`, `aria-describedby` concatène l'aide et le message d'erreur, `aria-invalid` uniquement quand état invalide connu. Les champs de mot de passe, date et heure peuvent réutiliser la même enveloppe plus une entrée native ; ne pas créer de widgets complexes par défaut. Les options avancées appartiennent à un groupe distinct, le formulaire de création rapide ne contient pas toutes les variantes simultanément. Résumé modifiable de la phrase interprétée, sans doublon systématique ; une habitude simple peut être créée avec son nom seul. Les contraintes de mot de passe viennent du module appelant (15 caractères pour un nouveau secret de l'espace privé, cf. PRIV-C02), collage et gestionnaires autorisés. La tâche créée depuis Aujourd'hui propose aujourd'hui par défaut ; la date peut être modifiée ou retirée et la note est repliée initialement.

### EL05 — NumberInput

Même enveloppe qu'EL04 ; input texte avec `inputMode="decimal"` ou `numeric` selon le métier, pour respecter la saisie française (virgule autorisée quand décimales possibles). Unité visible à côté, associée à la description accessible. Chiffres tabulaires, alignement gauche en saisie libre ; centre si petits pas. Min 48 px. Raccourcis −/+ de 44–48 px avec pas et bornes fournis par le domaine. Ils ne remplacent pas la saisie exacte. Si la place manque à 320 px, unité dessous, pas de rétrécissement des cibles. Nom accessible des step buttons contextualisé (« Augmenter la quantité »), bornes désactivées, pas d'autocorrection silencieuse. Vide ≠ zéro ; accepter les séparateurs décimaux autorisés et les groupements de milliers valides sans normalisation ambiguë. Rejeter les valeurs qui ne respectent pas la règle métier en expliquant comment corriger (par exemple cible positive obligatoire, zéro possible comme mesure). Pas de changement de modèle de données.

### Arbitrages retenus — section 02 (F01–F07)

| ID | Règle de conception |
|---|---|
| F01 | Erreur sous le champ, texte précis et bordure, association accessible ; vérification à la sortie et à l'enregistrement. |
| F02 | Résumé modifiable de l'interprétation de la phrase ; options développées seulement si nécessaire. |
| F03 | Date des tâches initialisée selon contexte (Aujourd'hui depuis Aujourd'hui) ; Sans date explicite ; note facultative repliée. |
| F04 | Saisie numérique exacte, vide distinct de zéro, unités et pas/bornes métier, validation sans conversion ambiguë. |
| F05 | Valeur en lecture seule copiable, sans cadenas systématique. |
| F06 | Contraintes du module appelant ; nouveau secret de l'espace privé : au moins 15 caractères selon PRIV-C02. |
| F07 | Champs 48 px, texte long min. 96 px, rayon 12 px, bordure 1 px, padding horizontal 16 px, labels et aide 14 px, saisie 16 px, cibles 44 px min./48 px par défaut, espacement 24 px, focus champ 3 px avec écart 2 px. |

Validation de direction : l'utilisateur a signalé la correction et demandé de passer à la section 03 le 27 décembre 2026 ; les planches corrigées n'ont pas été présentées à nouveau. Aucune validation d'exécution ni modification de l'application active. La galerie exploratoire existante n'est pas un rendu final de ces arbitrages.

## 6. Choix et contrôles

### EL06 — Checkbox

Case visuelle 24 × 24 px, radius 6 px (exception proposée pour une petite forme), contour 1–2 px `--hb-border`. Zone de clic de la ligne et du label ≥44 px ; gap 12 px. Repos blanc ; cochée pour choix générique bleu/blanc, pour **tâche terminée** vert/nuit. Indéterminé : trait et sémantique `indeterminate` uniquement si sélection partielle d'un ensemble, jamais pour une réalisation partielle d'habitude. Repos, sélection, focus, indisponible ; label cliquable, `<input type="checkbox">`, ne pas cacher la case du lecteur d'écran. Une tâche cochée peut être rouverte ; elle n'est pas barrée si cela nuit à la lisibilité. Pas de confirmation pour une action réversible fréquente.

### EL07 — RadioGroup

Cercle 24 px, contour 1–2 px, point bleu sélectionné 12 px ; zone ≥44 px, label 16 px. `fieldset` + `legend` et radios natives portant le même `name` unique par groupe ; navigation clavier native (Tab, flèches). Une seule option sélectionnée, pas d'état indéterminé ; un choix facultatif prévoit « Aucune » si c'est une option métier réelle. Préférer une présentation verticale pour les choix longs ; aide éventuelle près de chaque choix.

### EL08 — Switch

Rail 48 x 28 px, pouce 20 px, bordure claire contrastée à l'état désactivé ; zone du label 44 px min. Actif bleu / pouce blanc ; inactif fond blanc ou air avec contour de contrôle et pouce nuit ; position + texte/état accessible, pas uniquement une couleur. Préférence binaire immédiatement appliquée, `role="switch"` sur contrôle natif approprié avec état `checked` ou `aria-checked`, label stable ; ne pas changer le nom entre les deux états (« Rappels »). Un interrupteur n'est ni une confirmation de réussite ni une option en attente d'enregistrement dans un formulaire. Retour d'échec et restauration de l'état précédent si l'opération ne réussit pas. Rappel réel soumis aux règles d'autorisation et limites PWA, non simulé comme actif en production.

### EL09 — Select

Enveloppe Field, 48 px, chevron familier ; natif par défaut (`select`), label et option vide seulement si pertinente. Pas de sélecteur personnalisé si la plateforme fait le travail. Pour les choix structurants, préférer des radios visibles même avec cinq options ; pour choix courts exclusifs visibles, radio ou segmented. Les unités peuvent être personnalisées. Pour recherche/autocomplétion parmi beaucoup d'éléments, concevoir ultérieurement et tester la navigation clavier. Pas d'option préchoisie masquant une conséquence importante.

### EL10 — SegmentedControl

2 à 4 alternatives courtes, toutes visibles. Conteneur air, radius 12, padding 4 px, segment min 44 px de haut (total min 52 px), gap 4 px ; sélection bleu/blanc (radius 8 px) et repère visuel distinct (soulignement ou coche), non sélection nuit/clair. Si les libellés ne tiennent pas, basculer vers radio/select plutôt que défilement masqué. Pour un réglage exclusif, sémantique radio native ou `radiogroup` conforme ; pour un choix d'affichage exclusif, boutons bascule avec `aria-pressed` cohérent ; pour une vraie navigation de panneaux, un pattern d'onglets séparé. Animation du repère non obligatoire ; état final visible à mouvement réduit. Éviter ce composant sur les cinq fréquences si les libellés ne tiennent pas.

### EL11 — Chip

Rayon pilule, zone min 44 px même si la surface dessinée est plus compacte ; texte 14 px/600 ; gap 8 px. Filtre actif bleu/blanc, inactif air/nuit avec contour fonctionnel si nécessaire. Un filtre à bascule utilise `aria-pressed`, une suggestion qui remplit un champ utilise un bouton simple (ne pas lui attribuer un faux état sélectionné). Si l'utilisateur choisit exactement une option durable, radio plutôt que chips ambigus. Pas de badge décoratif ; le terme « chip » ne doit pas apparaître à l'utilisateur.

### EL12 — Icon

Grille 24 x 24, trait 1,8–2 px, caps arrondis, monochrome via `currentColor`, 16/20/24 px selon contexte. Pas de mélange d'emoji, dessins pleins et pictogrammes de styles hétérogènes ; ne pas remplacer les noms existants des icônes d'habitudes stockés. Une icône informative reçoit une alternative à proximité ; une icône accompagnée d'un label est décorative (`aria-hidden`). La bibliothèque actuelle (`Icon.tsx`, style Lucide) sera préservée sous réserve de vérifier origine/licence et coverage. Ajouter seulement les pictogrammes réellement manquants.

### Arbitrages retenus — section 03 (S01–S07)

| ID | Règle de conception |
|---|---|
| S01 | Quotas mensuels de 1 à 31 jours, plafonnement civil de la cible applicable avant P-05 ; afficher le plafond sans modifier la configuration. Voir HABILITY-01 §4.3 et HABILITY-05. |
| S02 | Choisir radio, liste ou segments selon la tâche, pas seulement le nombre d'options. Radios visibles pour les quatre modes et cinq fréquences. |
| S03 | Pas de préférence de début de semaine : lundi–dimanche selon le métier actuel. |
| S04 | Segment sélectionné identifiable par un repère supplémentaire, par exemple soulignement ou coche, sans réduction de la cible tactile. |
| S05 | Date de tâche : Aujourd'hui / Autre date / Sans date ; ouvrir le champ de date uniquement pour Autre date. Date initiale selon contexte (F03). |
| S06 | Singulier/pluriel, routine sans ordre imposé, rappels selon autorisations et capacités, unité personnalisable. |
| S07 | Harmoniser les maquettes Aujourd'hui (case 24 × 24 px, rayon 6), les sélecteurs des paramètres modifiables d'habitude et de date de tâche. Pas de refonte globale. |

Choix retenus sur la confirmation « ok » du 27 décembre 2026 ; les planches harmonisées et le CSS externe ne sont pas fournis pour vérification indépendante. Aucun test de production ni changement de l'application active.

## 7. Revue de l'existant et migration ultérieure

Constats sur le code actuel (inspection locale, sans changer les fichiers de production) :

| Élément existant | À conserver | Améliorer lors de l'intégration |
|---|---|---|
| `kit.tsx` classes `primaryButton`, `secondaryButton`, `dangerButton` | Mutualisation et minima 44/48 px | Mapper les rôles ; arrêter hover/disabled par opacité généralisée ; type explicite dans les formulaires ; Button partagé. |
| `IconButton` | Label accessible, cible 44 px, comportement pressed | Adapter variantes et contraste, état expanded si nécessaire. |
| `Field`, `FieldError` | Label, erreur de proximité | IDs dérivés de label risquent collisions ; `optional` et `hint` doivent pouvoir coexister ; garantir association des erreurs/aides au contrôle. |
| `NumberInput` / `fields.test.tsx` | Texte brut, virgule, unité décrite, pas bornés, tests | Préciser contexte des −/+ et reflow des unités ; tester décimales, vide et feedback. |
| `Segmented` | Rôle de préférence, choix visible, ResizeObserver | min-h 40 px sous cible produit, sémantique selon usage, animation optionnelle. |
| `Chip` | `aria-pressed` pour filtre | min-h 36 px sous cible 44 ; séparer suggestion et filtre. |
| `FormActions` / `SheetActions` | Raccourcis et bouton de validation | Annuler est actuellement masqué sur mobile dans FormActions ; s'assurer d'une sortie visible et cohérente sans perte inattendue. |
| `Setting` | Révélation progressive, `aria-expanded` | Préserver l'association intitulé/valeur et tester les noms longs ; fait partie des patterns avancés. |
| `Icon.tsx`, `base.css` | Kit existant, focus clavier, mouvement réduit | Vérifier licence, contraste focus sur chaque surface et contraintes clavier virtuel. |

Ne pas introduire deux bibliothèques concurrentes. Les variantes peuvent être migrées graduellement sur les composants existants, avec compatibilité des usages. Les constats de dimensions et conventions sont établis par lecture du code, pas par certification de chaque écran rendu.

## 8. Critères de validation de la galerie

| ID | Contrôle |
|---|---|
| EL-T01 | Boutons distinguent création, validation, secondaire et destructif ; nom et focus explicites ; un double appui en attente ne déclenche pas deux actions. |
| EL-T02 | Champ vide invalide, correction, valeur conservée et message associé ; texte saisi et placeholder distincts. |
| EL-T03 | Nombre décimal français, pas borné, zéro et vide distingués, unité visible, saisie exacte possible. |
| EL-T04 | Checkbox, radio, select, switch, segments et chip ont comportements distincts, clavier natif ou équivalent. Choix ordinaire bleu vs réalisation verte. |
| EL-T05 | 320/390/768/1280 px, zoom et libellés longs : aucun débordement ni cible rétrécie ; clavier et indication du focus. |
| EL-T06 | Contraste des états actifs et focus, mouvement réduit, lecteur d'écran ; aucune action conditionnée au survol seul. |
| EL-T07 | Aucune requête externe, aucune donnée de compte ou d'habitude réelle, aucun changement de production. |

**Vérifications exploratoires de la galerie (Chrome via Playwright) :** absence de débordement horizontal global aux largeurs 320, 390, 768 et 1280 px ; validation des champs vides puis correction, bornes de quantité, bascule, filtres, ouverture/fermeture du dialogue avec retour du focus, état d'attente, absence de requête HTTP externe et d'erreur JS. Ces vérifications portent sur la galerie, non sur l'application. Le test du lecteur d'écran, du zoom, des décimales, des contrôles du thème sombre et l'audit WCAG complet restent à réaliser. La valeur entière 0–100 de la démonstration est une borne arbitraire, pas une règle métier.

## 9. Arbitrages proposés

| ID | Décision |
|---|---|
| E01 | Révisée par COL08 : cinq variantes visuelles (création nuit, principal bleu, secondaire, tertiaire, destructif), un seul moteur Button. Orientation de création nuit retenue dans les dernières maquettes ; carré arrondi recommandé, contour sur rail et états complets à confirmer. |
| E02 | Cibles 44 px, bouton/champ standard 48 px et texte 16 px ; radius commun 12 px. |
| E03 | Champs natifs autant que possible, avec labels et erreurs associées ; nombre exact et raccourcis complémentaires. |
| E04 | Choix bleu, résultat acquis vert ; sémantique distincte checkbox/radio/switch/segmented/chip. |
| E05 | Icônes monolignes du kit actuel et pas de nouvelle dépendance si non nécessaire. |
| E06 | Galerie technique isolée du produit ; validation visuelle et comportementale avant migration, thème sombre traité ensuite. |

