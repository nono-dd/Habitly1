# Hability — Stabilisation 03 : interfaces et navigation

Date : 28 décembre 2026. Périmètre : code local, consolidation des parcours existants, sans nouvelle fonctionnalité ni modification de données personnelles.

## 1. Constats et corrections

| ID | Constat contrôlé | Correction |
|---|---|---|
| UI-01 | Une fiche ouverte depuis Gérer renvoyait vers Aujourd'hui, obligeant à rouvrir la gestion. | Retour au parent réel après consultation, pause/reprise, archivage ou suppression ; la création depuis Gérer y revient aussi. |
| UI-02 | Les filtres et la position de Gestion/Progression étaient perdus en quittant l'écran secondaire. | Gestion et Progression rejoignent les écrans conservés via React Activity ; conservation des positions et du contexte. |
| UI-03 | Depuis Progression, Réussites et Activité n'avaient pas de Retour propre ; depuis le menu personnel, le coffre renvoyait aux Réglages. | Navigation de retour tenant compte de l'origine, même via le retour du navigateur. Accès privé direct depuis le menu personnel ; l'ancien accès Réglages reste compatible. |
| UI-04 | Le fil d'Ariane des formulaires et du coffre désignait un parent fixe. | Parent transmis à la fiche/formulaire/coffre ; Annuler une nouvelle habitude ou un nouvel objectif depuis un écran principal revient à cet écran. |
| UI-05 | Segment sélectionné et filtre utilisaient l'encre au lieu du bleu d'action. | Bleu élan et texte blanc ; trait sous le segment actif, coche sur filtre, état `aria-pressed`, bordures de contrôle, retour à la ligne au besoin. |
| UI-06 | Annuler n'était pas visible dans les actions des formulaires mobiles ; hauteurs différentes et actions alignées à droite sur ordinateur. | Boutons et champs de 48 px minimum ; colonne de 640 px pour habitudes/objectifs, actions empilées sur mobile et alignées à gauche sur ordinateur. |
| UI-07 | Retour de Gestion isolé du titre ; titres secondaires tronqués. | Retour intégré à l'en-tête partagé, titres libres de revenir à la ligne, niveau de titre accessible ; pas de second H1 dans la fiche objectif. |
| UI-08 | Éditeur de tâche : date implicite et confirmation native `window.confirm`, suppression sans focus conservateur dédié. | Sélecteur Aujourd'hui/Autre date/Sans date, champ conditionnel ; dialogues Hability pour abandon et suppression ; focus sur Garder/Rester ; saisie conservée si annulation ou échec. Identifiants de titres de panneaux uniques. |
| UI-09 | Revue des captures de Progression : barres teintées par les anciennes couleurs et taux inconnu dessiné à 0 %. | Barres de régularité en vert acquis, pas de barre si taux non évaluable, libellé explicite des données incomplètes. « Réalisations » et vocabulaire neutre des comparaisons. |

## 2. Décisions et limites

- Aucune nouvelle destination principale, aucune nouvelle fonctionnalité métier. La gestion historique avancée, Réussites et Activité restent des vues secondaires ; la navigation principale demeure Aujourd'hui, Objectifs, Progression.
- Les couleurs des états sont sémantiques : bleu pour sélectionner/valider, vert pour réalisation, bleu nuit pour l'action globale Créer, rouge pour suppression/erreur. Aucun jaune ni changement de palette.
- Les composants hérités qui affichent des couleurs d'habitude personnalisées restent compatibles avec les données existantes ; ne pas réécrire les couleurs enregistrées. Les barres de régularité de Progression, en revanche, sont désormais sémantiquement vertes.
- La charte initiale prévoit Archivo, mais `public/fonts` contient seulement les deux fichiers DM Sans. La migration typographique n'est pas déclarée réalisée. Prévoir les fichiers Archivo licenciés et leurs largeurs avant de modifier la police, mesurer les retours à la ligne ensuite.
- Les vues secondaires ne sont pas des reproductions pixel à pixel de toutes les maquettes : priorité aux composants partagés, à la lisibilité et à la navigation. La vue de gestion conserve ses outils historiques. Pas de tests sur téléphone physique ni lecteur d'écran réel à ce stade.
- Les chemins depuis les écrans secondaires non conservés, la navigation au clavier intégrale, la gestion d'empilement des modales, les cas de zoom et le contraste des thèmes restent à vérifier lors de la recette d'accessibilité.

## 3. Fichiers modifiés et reprise

- `src/App.tsx` : origine des écrans, profondeur de navigation, conservation des écrans Gestion/Progression.
- `src/components/ui/kit.tsx` : en-têtes, choix segmentés, filtres, boutons et champs, actions de formulaires.
- `src/components/checkin/HomeScreen.tsx`, `src/components/activity/ActivityScreen.tsx`, `src/components/badges/BadgesScreen.tsx`, `src/components/private/PrivateGate.tsx`, `src/components/private/PrivateScreen.tsx` : parcours secondaires.
- `src/components/habits/HabitForm.tsx`, `src/components/goals/GoalForm.tsx`, `src/components/goals/GoalDetailScreen.tsx` : parent, colonne, titre.
- `src/components/Today.tsx` : panneaux et éditeur de tâches.
- `src/components/stats/StatsScreen.tsx` : taux sans données évaluables, couleur sémantique et libellés.
- `e2e/secondary-navigation.spec.ts` : nouveaux parcours aux largeurs 320/1280 px (fiche depuis Gérer, accès privé/retour navigateur, période de Progression conservée après Réussites et Activité).
- `e2e/pause.spec.ts`, `e2e/today.spec.ts` : régressions adaptées au retour correct et aux confirmations.

## 4. Vérifications

- Premier build : erreurs de syntaxe dans deux titres de formulaire puis correction ; un premier lancement Vitest avait chargé ces fichiers avant la correction (960 tests réussis dans 80 fichiers, deux fichiers non chargés). Relancer la suite sur les sources finales.
- Build intermédiaire réussi (442,33 kB JS d'entrée minifié, 143,66 kB gzip). Chromium intermédiaire : **8/8** réussis (16,3 s), avant la dernière harmonisation de l'éditeur de tâche.
- Suite complète après correction et harmonisation des tâches : **1 021 / 1 021** tests, 82 fichiers (208,16 s). Lint ciblé des composants modifiés avant UI-09 : aucune sortie d'erreur.
- Build suivant réussi : 442,77 kB minifié (143,81 kB gzip), service worker généré. **17/17** parcours Chromium (1,1 min), notamment créations aux différents formats, suppression, retour, tâches/confirmations et pause. Inspection des captures de Progression 320 et 1280 px, d'où UI-09.
- Dernière retouche UI-09 : build réussi (442,77 kB minifié, 143,81 kB gzip), lint de StatsScreen sans erreur. Premier essai ciblé : l'ancienne habitude injectée directement dans IndexedDB n'était pas visible sans rechargement (4/5) ; rechargement explicite de la fixture et sélecteur XPath corrigés. **5/5** parcours Chromium sur le dernier build (7,1 s), dont la vérification d'un historique incomplet sans barre 0 %. Les 1 021 tests unitaires et les 17 parcours complets ont été exécutés juste avant cette retouche UI uniquement ; ne pas les présenter comme une nouvelle exécution intégrale après UI-09.
- Commandes : `npm test`, `npm run build`, `npm run test:e2e`. Journaux bruts temporaires : `node_modules/hability-phase3-*.log`.
- Pas de déploiement, de commit, d'effacement intentionnel de données personnelles ou de migration destructive.

## 5. Suite

Étape 04 : recette accessibilité/responsive, revue clavier/modalités et focus, thème sombre, contrastes, performance et robustesse PWA. Puis une recette de bout en bout sur une copie de données. Les limites historiques et d'intégrité encore ouvertes sont recensées dans les journaux 01 et 02.
