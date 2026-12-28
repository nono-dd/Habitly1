# Hability — Stabilisation 04 : accessibilité et ergonomie

Date : 28 décembre 2026. Périmètre : code local, sans nouvelle fonction métier ni publication.

## 1. Constats et décisions

| ID | Constat | Correction |
|---|---|---|
| AX-01 | Une feuille modale piégeait la tabulation mais laissait le fond accessible. | Isolation native `inert` des couches non actives avec une pile partagée. Seule la modale supérieure reçoit Tab et Échap. |
| AX-02 | Le retour de focus pouvait pointer sur un élément masqué ou retiré ; certaines commandes masquées pouvaient être comptées dans la boucle. | Mémorisation de l'élément d'ouverture, restauration après retrait de l'isolation, repli vers la modale supérieure ou le contenu principal ; exclusion des contrôles masqués, désactivés et notes repliées. |
| AX-03 | Les confirmations empilées pouvaient répéter les mêmes identifiants. | Identifiants React `useId` uniques pour titre et description. La confirmation garde le focus initial sur l'annulation. |
| AX-04 | Aucun raccourci direct au contenu et changement de vue parfois sans destination clavier. | Lien d'évitement visible au focus, contenu principal focalisable, focus réorienté sur changement d'écran sans voler celui d'un champ déjà actif. |
| AX-05 | Après la création rapide, le clavier pouvait perdre le point de reprise. | Focus rendu au bouton Ajouter une tâche après validation ou annulation. |
| AX-06 | Certains anneaux de focus se fondaient dans les aplats de marque ; cases à cocher trop dépendantes du rendu natif. | Anneau adapté au support, case de tâche bordée avec coche explicite, repli natif en mode couleurs forcées. Boutons sans baisse d'opacité au survol. |
| AX-07 | Des groupes de choix n'avaient pas de nom ; raccourcis désactivables uniquement sur ordinateur. | Groupes de champs associés à leur libellé ; choix de période et préférences nommés ; même réglage des raccourcis sur mobile et ordinateur. |
| AX-08 | Une notification longue pouvait être tronquée sur un écran étroit. | Retour à la ligne et message entier, sans imposer de hauteur fixe. |

## 2. Règles à préserver

- La palette validée demeure : création bleu nuit, validation bleu élan, réalisation verte, danger rouge. Pas de jaune réintroduit, pas de nouvelle couleur de marque.
- Couleur et texte/icône doivent se compléter ; le fond vert d'une progression ne remplace jamais sa valeur numérique. Le contraste du remplissage vert sur certains rails clairs est faible : ne pas l'employer comme seul signal.
- Le choix de conserver le réglage de raccourcis existant (désactivable, désormais présent sur tous les formats) évite d'inventer une nouvelle préférence.
- Une modale ne doit jamais laisser le clavier atteindre une commande d'arrière-plan. Les animations de fermeture restent inertes et masquées pour les aides techniques ; elles sont supprimées en mouvement réduit.
- Pas de modifications de la base réelle, pas de migration ni d'ajout de fonctionnalités.

## 3. Références de conception

- W3C ARIA APG, Dialog (Modal) Pattern : https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
- W3C WCAG 2.2, Understanding Reflow : https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
- W3C, How to Meet WCAG (Quick Reference) : https://www.w3.org/WAI/WCAG22/quickref/

Ces références guident les tests ; elles ne constituent pas une certification de conformité de Hability.

## 4. Fichiers à reprendre

- `src/components/ui/Sheet.tsx`, `modalIsolation.ts`, `ConfirmDialog.tsx`, `Sheet.test.tsx` : pile modale, isolation et restauration du focus.
- `src/components/ui/kit.tsx`, `NoticeBar.tsx` : composants transversaux.
- `src/App.tsx`, `design-system/base.css`, `src/components/today.css`, `src/components/Today.tsx` : navigation, focus, cases et création rapide.
- `src/components/settings/SettingsScreen.tsx`, `src/components/stats/StatsScreen.tsx`, `src/components/badges/BadgesScreen.tsx`, `src/components/activity/ActivityScreen.tsx` : choix et réglages nommés.
- `e2e/accessibility.spec.ts` : parcours clavier et confirmations imbriquées en Chromium, contraste des jetons présents dans le build, reflow à 320 px, clair/sombre, désactivation des raccourcis.
- `src/components/stats/StatsScreen.test.tsx` : assertions de libellé alignées sur la formulation plus prudente « Ta régularité est la plus élevée » introduite à l'étape 03 ; mêmes exigences métier (ne pas inventer un meilleur jour).

## 5. Vérifications

- Build TypeScript / Vite / PWA réussi : JS d'entrée minifié 444,75 kB (144,52 kB gzip), service worker et 45 entrées précachées.
- 15/15 tests unitaires ciblés (Sheet, ConfirmDialog, champs).
- Première recette Chromium : 42/45 réussis. Les 3 nouveaux tests nécessitaient des corrections de la méthode de test : `inert` vérifié par le focus natif plutôt que par le moteur de locators, variables de couleurs réellement livrées plutôt que jetons non utilisés écartés au build, sélecteurs de navigation compatibles avec l'apostrophe typographique. Les relances sont consignées ci-dessous.
- Relance finale des 3 nouveaux tests Chromium : **3/3** réussis, sur le même build. Les 42 autres parcours ciblés sont donc également validés sur ce build. Deux captures de Progression à 320 px (clair/sombre) inspectées visuellement : contenu lisible, commandes présentes, pas de débordement horizontal constaté.
- Lint ciblé : aucune erreur relevée. `git diff --check` ciblé : aucune erreur d'espaces, avertissements usuels LF/CRLF uniquement.
- Test unitaire de Progression réexécuté après mise à jour des assertions de texte : **7/7** réussis.
- Suite complète Vitest : **1 022 / 1 023** réussis, 82 fichiers réussis sur 83 (245,79 s). L'unique échec était l'ancienne assertion `/meilleur jour/` (libellé modifié à l'étape 03). La relance ciblée ci-dessus a validé les 7 tests de ce fichier après correction. Aucun code applicatif modifié entre ces deux exécutions ; une nouvelle exécution intégrale est néanmoins requise en recette finale pour obtenir le résultat complet sur les tests finaux.
- Journaux temporaires : `node_modules/hability-phase4-*.log`.

## 6. Limites et suite

- Les tests navigateur utilisent des fixtures isolées ; pas de test sur téléphone physique, Safari/iOS, Firefox ni lecteur d'écran réel. La validation à 320 CSS px n'est pas un essai intégral à 400 % de zoom, ni un audit WCAG exhaustif.
- Archivo demeure à intégrer si la police officielle est disponible localement : le projet utilise encore DM Sans. Ne pas bloquer l'accès par une police réseau.
- Le thème sombre, les contrastes des principaux jetons et les parcours automatisés ne garantissent pas toutes les combinaisons graphiques, les états forcés ou les contenus utilisateur atypiques.
- Étape 05 : performance et robustesse PWA (mesures avant optimisation, démarrage hors ligne, mises à jour du service worker, reprises et stockage, jeux de données volumineux). Puis recette finale sur une copie représentative et sauvegardée.
