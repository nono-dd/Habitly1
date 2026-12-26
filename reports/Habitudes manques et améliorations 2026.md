# Fiabilise les détails avant d'ajouter des fonctions

**Ton application a déjà les fonctions des meilleures. Ce qui l'en sépare, c'est la fiabilité des détails.** Une saisie peut se perdre sans avertissement, certaines actions n'ont pas de retour possible, et les formulaires ne suivent pas tous les mêmes règles. Le cas le plus grave : appuyer sur « Ajouter » avec un relevé d'objectif vide enregistre 0, et « Perdre 5 kg » passe de 48 % à 100 %. Viennent ensuite quelques manques réels, surtout autour des notes, des habitudes déjà faites et de la sauvegarde. Je te conseille cet ordre : ne plus rien perdre, unifier les formulaires, rendre les écrans fluides, ajouter les détails qui manquent, puis seulement le reste. La création d'une habitude est déjà très courte (2 touches) : il ne faut rien y ajouter d'obligatoire.

Ce rapport s'appuie sur la documentation et les notes de version des applications, sur des avis d'utilisateurs, et sur un parcours de ta version du jour à quatre tailles d'écran. J'ai relu dans le code les points les plus importants. Les limites sont à la fin.

## Aucune application ne gagne partout : quatre servent de modèle

Aucun suivi d'habitudes n'a été primé en 2026 aux [Apple Design Awards](https://www.apple.com/newsroom/2026/06/apple-reveals-winners-of-the-2026-apple-design-awards/) ni au [palmarès Google Play](https://blog.google/products-and-platforms/platforms/google-play/best-of-play-awards-2026). Les références se jugent donc sur leurs détails. Les quatre premières du tableau sont les plus utiles pour toi.

| Application | Ce qu'elle fait mieux que les autres | Ce que tu peux en retenir |
|---|---|---|
| **HabitKit** (iPhone, Android) | Habitudes faites [laissées en place, descendues ou masquées](https://habitkit.app/changelog/1.18.1) ; [note sur n'importe quel jour](https://habitkit.app/changelog), même manqué ; sept jours de copies automatiques | Le meilleur modèle pour ta liste et tes sauvegardes |
| **Habitify** (toutes plateformes, web compris) | [Ctrl+Z](https://feedback.habitify.me/changelog/habitify-web-and-desktop-300) annule une coche sur ordinateur ; [toutes les notes dans un seul fil](https://feedback.habitify.me/changelog) | L'annulation et la relecture des notes |
| **Streaks** (Apple) | Propose de cocher [un hier oublié](https://streaks.app/help/task-suggestions/) ; signale [le jour où la série est en jeu](https://streaks.app/help/task_dot/) | Les petits signes utiles au bon moment |
| **Griply** (web et mobiles) | Une habitude peut [ajouter sa quantité à un objectif](https://griply.app/changelog/measure-goals-by-their-habits-let-habits-update-your-goals-and-keep-a-number-in-range) (en version d'essai) | Le lien entre habitudes et objectifs |
| **Todoist** (tâches) | Un mot mal compris dans la phrase [s'annule d'un toucher](https://www.todoist.com/help/articles/turn-smart-date-recognition-on-or-off-63WfIr) | La référence pour la création par phrase |
| **Loop** (Android, gratuit) | Un [score qui baisse un peu](https://github.com/iSoron/uhabits/discussions/689) après un oubli, au lieu de retomber à zéro | L'indulgence, que tu as déjà avec les gels |
| **(Not Boring) Habits** (iPhone) | La coche est un [petit événement](https://developer.apple.com/news/?id=9ab1g4r3), avec animation, son et vibration | À réserver aux grandes étapes |

Un signe commun à 2026 : [HabitKit](https://habitkit.app/changelog), [Griply](https://griply.app/changelog/repeat-a-habit-every-x-days-filters-for-today-and-upcoming-and-more) et d'autres ont publié des corrections contre les erreurs de manipulation. **Tolérer l'erreur est devenu une marque de qualité.**

Les avis vont dans le même sens. Sur 150 avis de 1 à 3 étoiles tirés au hasard dans [les avis publics de l'App Store](https://itunes.apple.com/us/rss/customerreviews/page=1/id=1111447047/sortby=mostrecent/json) et classés à la main, 51 % parlent d'argent, 18 % de bugs ou de lenteur, 9 % d'une application trop compliquée et 5 % de données perdues ou mal synchronisées. La perte d'une série n'apparaît que dans 3 % des cas. Ton application est gratuite : la première cause de colère ne te concerne pas. Les bugs, la complexité et les pertes, si.

## Ce qui est déjà bon et qu'il ne faut pas toucher

- **La création par une phrase.** Tu écris, l'application comprend, et on peut rendre un mot au nom. Une habitude simple prend 2 touches, une habitude tirée d'un modèle 3.
- **Le passé préservé.** Changer le rythme ou l'objectif d'une habitude ne réécrit pas ses jours passés. HabitKit et Griply en font aujourd'hui un argument.
- **L'indulgence.** Les gels, la pause et « Passer ce jour » sont là, avec leur effet expliqué. La recherche va dans ce sens : montrer une série cassée [fait baisser la continuation](https://doi.org/10.1093/jcr/ucac029), moins quand on peut la réparer.
- **La vue sur plusieurs jours.** Sur grand écran, ton tableau montre 14 jours d'un coup. Habitify n'a sorti sa vue semaine qu'en [octobre 2026](https://feedback.habitify.me/changelog).
- **Les bases techniques.** Le hors ligne fonctionne, les textes sont lisibles dans les deux thèmes, et une sauvegarde invalide est refusée avant de toucher à tes données.
- **Les choix déjà pris.** « Lire » ou « Courir » commencent sur « Je coche », l'unité est seulement proposée, et seuls les cas évidents sont pré-remplis.

## Ce qui ne va pas aujourd'hui, écran par écran

Les écrans sont classés du plus grave au moins grave. « Testé » veut dire rejoué dans l'application, « vu » visible sur une capture, « code » lu dans le code sans être rejoué.

| Écran | Problème | Preuve et endroit |
|---|---|---|
| **Détail d'un objectif** | Un relevé vide enregistre 0. Ce relevé ne peut ensuite être ni vu en liste, ni corrigé, ni supprimé | Testé (`GoalDetailScreen.tsx:374-377`) |
| | « Marquer terminé » et « Abandonner » agissent aussitôt, et rien ne permet de rouvrir l'objectif | Testé (`GoalDetailScreen.tsx:180, 186`) |
| | Une étape se supprime d'un toucher, sans retour | Testé (`GoalDetailScreen.tsx:338`) |
| | Un objectif terminé affiche « 20 Jours restants » alors que la date est passée de 20 jours | Vu (`GoalDetailScreen.tsx:106`) |
| | La courbe de poids est plate, car l'échelle va de 0 à 100, et ses chiffres sont coupés à gauche | Vu (`GoalDetailScreen.tsx:226, 235`) |
| **Tous les formulaires** | Quitter la page perd la saisie, sans avertir | Testé (`App.tsx`) |
| **Toutes les feuilles** (panneaux qui montent du bas) | Le bouton retour du téléphone ferme la feuille et l'écran derrière elle. Depuis Aujourd'hui, il quitterait l'application : **déduit, pas testé** | 1er cas testé (`useBackButton.ts`) |
| **Saisie du jour** | La note est perdue si tu fermes sans « Enregistrer la note » | Testé (`QuickEntrySheet.tsx`) |
| | Pas de note possible sur une habitude à cocher tant qu'elle n'est pas faite | Code (`QuickEntrySheet.tsx:215`) |
| **Notes (espace privé)** | Une note du journal se supprime d'un toucher, sans retour | Testé (`PrivateJournalView.tsx:87`) |
| | La règle des 4 caractères du mot de passe n'est jamais dite : le bouton reste gris | Testé (`PrivateGate.tsx:55`) |
| **Réglages** | Un import réussi ne dit rien, car l'écran se ferme avant le message | Testé (`SettingsScreen.tsx:136`) |
| **Stats** | Sans aucune coche : « 0 % » et « Ton meilleur jour est le mercredi » | Vu (`StatsScreen.tsx:112`) |
| **Détail d'une habitude** | Pour cocher aujourd'hui, il n'y a qu'une case de 16 px dans la grille | Vu (`HabitDetail.tsx`) |
| | C'est l'écran le plus lent à ouvrir | Mesuré, voir plus bas |
| **Aujourd'hui** | Au retour d'un détail, tout est remis à zéro : position, filtre, vue, jour choisi | Testé (`App.tsx:314`) |
| | Environ 3 habitudes visibles sur un petit téléphone (360×640) | Vu |
| | Le rappel de sauvegarde est tout en bas, sous les habitudes archivées | Vu (`HomeScreen.tsx:590`) |
| **Objectifs** | La liste saute de 537 px à l'ouverture | Mesuré 7 fois sur 7 (`GoalsScreen.tsx:105`) |
| **Réussites** | Un badge gagné ne déclenche aucun message | Testé |

Il reste de petites fautes à corriger d'un coup : « 1 points », « 1 complétions », « 1 pages », la date « 2026-12-30 » écrite telle quelle, et « Créer une autre habitude » alors qu'il n'y en a aucune. Le conseil « Alt + ↑/↓ » s'affiche aussi sur téléphone, où il ne sert à rien.

## Les formulaires : onze règles, les mêmes partout

Les deux grands formulaires, habitude et objectif, se ressemblent déjà beaucoup. L'écart vient surtout des petits : défi, relevé, note, mot de passe.

| Règle unique | Ne la suivent pas aujourd'hui |
|---|---|
| 1. Un libellé toujours visible au-dessus du champ | Quantité, note, faire le point, relevé, étape, mot de passe, prénom et nom du profil |
| 2. Le bouton principal est toujours actif ; s'il manque quelque chose, il mène au champ et dit quoi écrire | Grisé sans explication : défi, quantité, faire le point, étape, bienvenue, mot de passe. Actif mais accepte le vide : relevé |
| 3. L'erreur s'affiche au clic, juste sous le champ, et disparaît dès que c'est corrigé | Objectif (unité manquante signalée en bas du bloc), mot de passe |
| 4. Une valeur impossible est refusée avec une phrase claire | Défi (accepte 31 jours dans un mois de 30, et un mois passé) ; relevé vide |
| 5. Rien de saisi ne disparaît en silence | Tous, sauf le profil qui s'enregistre tout seul |
| 6. Après l'enregistrement, un court message le confirme | Tous ceux qu'on enregistre, sauf la création d'habitude et le profil |
| 7. Entrée valide un champ d'une seule ligne | Relevé, création du mot de passe (défi : non testé) |
| 8. Un nombre se saisit partout pareil : clavier à chiffres, virgule acceptée, unité visible à côté. Les boutons − / + s'ajoutent pour les petits nombres, [pas pour les grands écarts](https://www.nngroup.com/articles/input-steppers/) | Quantité et relevé (unité seulement en texte grisé) ; « Jours visés » du défi (sans − / +) |
| 9. Choisir une habitude se fait toujours dans la même liste illustrée | Défi et journal privé (menu du navigateur) |
| 10. Les mêmes mots partout : « facultatif », « jours » | Note et relevé (« optionnel ») ; « 10 j » dans l'objectif ; exemple « Finance » pour la pastille « Finances » |
| 11. Une action réversible se fait aussitôt, avec « Annuler » ; une action définitive demande confirmation | Terminer, abandonner, supprimer une étape ou une note privée |

**Deux façons de fermer, pas plus.** Un formulaire qu'on enregistre a « Annuler » et un bouton qui dit l'action ; au téléphone, la flèche joue le rôle d'« Annuler ». Une feuille où chaque toucher compte déjà (quantité, étapes, pause, état d'un jour) a une croix. Dans ces feuilles, la note s'enregistre toute seule à la fermeture : [dans le doute, mieux vaut sauvegarder](https://www.nngroup.com/articles/cancel-vs-close/).

### Là où les guides se contredisent, voici mon choix

**Quand montrer l'erreur ?** Les spécialistes de [NN/g](https://www.nngroup.com/articles/errors-forms-design-guidelines/) conseillent de le faire en quittant le champ, [Apple](https://developer.apple.com/design/human-interface-guidelines/entering-data) pendant la saisie, et le [service public britannique](https://design-system.service.gov.uk/patterns/validation/) seulement au clic. Garde le clic : tes formulaires sont courts, et tes deux grands le font déjà. Une seule exception, quand deux réponses se contredisent, comme une échéance avant le début.

**Griser le bouton ?** [Apple](https://developer.apple.com/design/human-interface-guidelines/entering-data) attend que tout soit rempli ; le [service public britannique](https://design-system.service.gov.uk/components/button/) et [Google](https://web.dev/articles/sign-in-form-best-practices) le déconseillent. Garde-le actif : un bouton gris ne dit pas ce qui manque, comme le montre ton mot de passe. Bloque-le seulement pendant l'enregistrement.

**Une seule ligne ouverte à la fois ?** [NN/g](https://www.nngroup.com/articles/accordions-on-desktop/) déconseille de refermer les autres si on a besoin de plusieurs. Garde ton fonctionnement : chaque ligne fermée montre sa valeur, donc rien n'est caché.

**Brouillon ou avertissement ?** [Linear](https://linear.app/docs/creating-issues.md) garde un brouillon, [Apple](https://developer.apple.com/design/human-interface-guidelines/sheets) demande confirmation. Choisis l'avertissement, et seulement si quelque chose a changé : « Continuer » ou « Quitter sans enregistrer ». Tes saisies sont courtes, un brouillon serait plus lourd à comprendre.

### La création : ne rien alourdir

La création est déjà courte. Le gain se trouve ailleurs : ajouter une note à une habitude à cocher demande 4 touches, dont la coche obligatoire. Deux ajouts restent sans poids à la création. D'abord, le même message de confirmation pour les objectifs que pour les habitudes. Ensuite, comprendre « après le café » dans la phrase et l'afficher dans la ligne « Rappel » : aucune touche de plus pour qui l'ignore. Relier une habitude à un moment précis est l'idée [la mieux soutenue par la recherche](https://doi.org/10.1080/10463283.2024.2334563) (642 tests, étude lue en résumé), mais aucun essai trouvé ne porte sur le formulaire d'une application.

À l'inverse, demander « Pourquoi ? » ou « Qui veux-tu devenir ? » alourdirait la création pour [un effet mal prouvé](https://isps.yale.edu/research/publications/isps16-06) (étude vue en extrait seulement).

## Ce qui manque face aux meilleures

Les votes ci-dessous viennent de deux tableaux publics : [Habitify](https://feedback.habitify.me/) (839 demandes lues) et [Loop](https://github.com/iSoron/uhabits/discussions) (916 discussions lues). Ils montrent une envie, pas une preuve d'efficacité.

### À ajouter

| Manque | Pourquoi | Poids à la création |
|---|---|---|
| **Note sur un jour non fait, et toutes les notes d'une habitude au même endroit** | 134 votes chez Habitify pour les notes réunies, [35 chez Loop](https://github.com/iSoron/uhabits/discussions/194) pour la note par jour. Aujourd'hui, les anciennes notes ne se relisent que dans Activité | Aucun |
| **Cocher aujourd'hui depuis le détail** | Les habitudes chiffrées ont déjà ce bouton, pas celles à cocher | Aucun |
| **Choisir où vont les habitudes faites** : en place, en bas ou masquées | Répond aux 3 habitudes visibles sur petit écran. Garder « en place » par défaut | Aucun |
| **Rappeler un hier oublié**, d'une phrase neutre qui ouvre ce jour | Streaks le fait. Une étude proche montre qu'[inviter à se rattraper](https://doi.org/10.1177/00222429261435604) aide à persévérer | Aucun |
| **Un message quand un badge tombe** | L'effet des badges est réel mais modeste, et [s'estompe en quelques mois](https://pubmed.ncbi.nlm.nih.gov/34982715/) : une phrase suffit | Aucun |
| **Une sauvegarde plus sûre** | Copie quotidienne : [37 votes chez Loop](https://github.com/iSoron/uhabits/discussions/178) | Aucun |
| **Un lien plus complet entre habitude et objectif** | Voir ci-dessous | Facultatif, dans « Mesure » |

**Les objectifs sont déjà en partie nourris par les habitudes.** Un objectif peut suivre la régularité d'une habitude. Il manque trois choses : ajouter les quantités (lire 20 pages fait avancer « 3 000 pages »), voir l'objectif depuis l'habitude, et pouvoir toucher l'habitude depuis l'objectif. Autre point lu dans le code : ce pourcentage mesure la régularité depuis le début, donc un objectif peut afficher 100 % dès le premier jour réussi. L'appeler « Régularité » plutôt que « Progression » serait plus juste.

**La sauvegarde a une limite propre au web.** Une copie gardée dans l'application protège d'un mauvais import, pas d'un effacement par le navigateur. Or Safari [efface les données d'un site](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) après 7 jours d'utilisation du navigateur sans visite de ce site. Le risque est bien moindre si l'application est installée sur l'écran d'accueil. L'enregistrement automatique dans un fichier choisi [n'existe pas dans tous les navigateurs](https://developer.mozilla.org/en-US/docs/Web/API/Window/showSaveFilePicker). Il faut donc combiner une copie interne, un rappel bien visible et une invitation à installer l'application. L'espace privé a son propre export : le rappel devrait en tenir compte.

### Facultatif

| Idée | Intérêt | Réserve |
|---|---|---|
| « 1 fois par mois », « tous les 3 jours » | Les rythmes sont le premier thème chez Habitify (environ 1 100 votes, dont une partie pour des rythmes que tu as déjà). Ton application reconnaît ces phrases mais répond qu'elle ne sait pas les suivre | Touche au calcul des séries |
| Date de fin d'une habitude | Demande la plus votée chez Habitify (305) | À mettre dans « Rythme », sans nouvelle ligne |
| Regrouper par moment de la journée | Présent chez Habitify, TickTick et Griply | Alourdit la création si on le demande ; à déduire de l'heure du rappel |
| Bilan de l'année | HabitKit et Streaks en ont un | Utile une fois par an |
| Raccourcis clavier, dont Ctrl+Z | Confort sur ordinateur | Les raccourcis d'une lettre [doivent pouvoir se couper](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html) |
| Dupliquer une habitude | 35 votes chez Habitify, 5 chez Loop | Peu utile, la création est rapide |

### À écarter, ou impossible sans serveur

**Les rappels quand l'application est fermée** demandent un serveur : le projet qui les aurait permis dans Chrome [a été abandonné](https://developer.chrome.com/docs/web-platform/notification-triggers). Ton formulaire le dit déjà honnêtement, garde cette phrase. **La synchronisation entre appareils** est très demandée ([85 votes chez Loop](https://github.com/iSoron/uhabits/discussions/104)), mais demande aussi un serveur et changerait la promesse « tes données restent chez toi ». **La vibration sur iPhone** [n'est pas disponible](https://webstatus.dev/features/vibration) pour un site, et un **widget d'écran d'accueil** ne peut pas être livré comme dans une application native (Android n'a pas été étudié). **L'assistant IA, le blocage d'applications et la mascotte** ajouteraient de la complexité, alors que 9 % des avis mécontents s'en plaignent déjà ailleurs.

## Netteté et fluidité : les chiffres et les cibles

Les mesures viennent d'un PC, à vitesse normale puis ralenti quatre fois pour imiter un appareil lent. Les écarts entre passages sont grands : retiens les ordres de grandeur. Sous [0,1 seconde](https://www.nngroup.com/articles/response-times-3-important-limits/), une action paraît immédiate ; Google juge bonne une réponse sous [0,2 seconde](https://web.dev/articles/inp).

| Action | Normal | Ralenti ×4 | Cible |
|---|---|---|---|
| Cocher | 53 ms | 377 ms | Moins de 100 ms, 200 au pire |
| Ouvrir la saisie d'une quantité | 42 ms | 388 ms | Idem |
| Ouvrir le détail d'une habitude | 117 ms | **1 090 ms** | Moins de 200 ms |
| Ouvrir le formulaire, 1re fois | **343 ms** | 611 ms | Comme la 2e fois |
| Rouvrir le formulaire | 20 ms | 150 ms | Déjà bon |
| Premier affichage de l'application | non mesuré | 2,9 s (4,2 s sur réseau lent) | [2,5 s](https://web.dev/articles/vitals) |
| Saut de la page Objectifs | 0,29 | 0,29 | [0,1 ou moins](https://web.dev/articles/cls) |

**« Chargement… » ne devrait presque jamais apparaître.** Il dure environ 300 ms à la première ouverture de plusieurs écrans, alors qu'il est conseillé de [ne rien montrer sous une seconde](https://www.nngroup.com/articles/skeleton-screens/). Cette durée très stable semble venir d'un délai ajouté par React, l'outil qui affiche les écrans : c'est déduit, pas prouvé. Le remède est double : préparer les écrans en avance, et laisser l'écran précédent visible en attendant.

**Le saut d'Objectifs** vient des défis, qui s'affichent avant les objectifs puis descendent. Il suffit d'afficher les deux ensemble. Le score officiel de Google ne le compterait pas, car il suit un toucher, mais l'œil le voit.

**Le détail d'une habitude** porte 367 petits boutons, un par jour. Une seule zone qui repère le jour touché serait plus légère. Au téléphone, montrer d'abord les derniers mois permettrait aussi d'agrandir les cases : elles font 16 px, pour [24 au minimum et 44 idéalement](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

**Les feuilles** s'ouvrent en 0,26 s mais se ferment d'un coup. Une fermeture un peu plus courte que l'ouverture suffirait, vers 0,2 s : c'est mon choix, pas une norme.

**Côté netteté**, en thème clair, un jour fait et un jour manqué se distinguent trop peu : contraste de 1,33 pour le jaune à 2,20 pour l'indigo, là où il faut [au moins 3](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). Ajoute un petit signe, pour ne jamais dépendre de la couleur seule. Vérifie aussi sur un vrai téléphone que le clavier ne cache pas « Enregistrer » : le [réglage prévu pour cela](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport) n'est pas dans ta page.

## Le plan : cinq lots, du plus urgent au plus lointain

| Lot | Contenu | Pourquoi à ce rang | Taille |
|---|---|---|---|
| **1. Ne plus rien perdre, ne plus rien dire de faux** | Relevé vide refusé, liste des relevés à corriger ou supprimer ; « Annuler » après terminer, abandonner ou supprimer, et bouton « Rouvrir » ; avertissement si un formulaire a changé ; note enregistrée à la fermeture ; retour qui ferme d'abord la feuille ; informations fausses et fautes corrigées ; message après import ; rappel de sauvegarde remonté | Ce sont les seuls défauts qui abîment tes données ou ta confiance | Moyen |
| **2. Les mêmes règles partout** | Les onze règles, d'abord sur le défi, le relevé, la note et le mot de passe | Le lot 1 crée le message « Annuler » et l'avertissement ; ici, on les étend | Moyen |
| **3. Des écrans fluides** | Position, filtre, vue et jour gardés au retour ; plus de « Chargement… » ; plus de saut sur Objectifs ; fermeture animée ; détail allégé avec cases plus grandes ; signe pour les jours faits | Se sent à chaque usage, mais ne fait rien perdre | Moyen |
| **4. Les détails qui manquent** | Notes sur un jour non fait et historique ; cocher depuis le détail ; hier oublié ; place des habitudes faites ; message de badge ; copie automatique ; quantités d'une habitude ajoutées à un objectif | De vraies nouveautés, à poser sur une base saine | Grand |
| **5. Plus tard** | Nouveaux rythmes et date de fin, moments de la journée, raccourcis clavier, bilan de l'année ; rappels application fermée si tu acceptes un serveur | Utile, mais rien n'est cassé sans eux | Grand |

J'ai changé deux choses par rapport à un découpage plus simple. La **liste des relevés** est dans le lot 1, car bloquer le vide ne répare pas un 0 déjà enregistré. Le **rappel de sauvegarde** y est aussi, parce que le remonter est un petit changement qui protège tout le reste.

Pour « Annuler », affiche le message environ 10 secondes. Android va [jusqu'à 10 secondes](https://raw.githubusercontent.com/androidx/androidx/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/SnackbarHost.kt), Adobe [ne le ferme jamais seul](https://react-spectrum.adobe.com/v3/Toast.html). Dix secondes suffisent si un autre retour existe, comme « Rouvrir ». Pour une étape ou une note privée, qui n'en ont pas, laisse le message jusqu'à ce qu'on le ferme ou qu'on change d'écran.

## Ce que cette recherche ne dit pas

- **Aucune application concurrente n'a été installée.** Je connais leurs fonctions par leurs textes, pas la sensation de leurs animations. Quand un point n'a pas pu être vérifié, je ne l'ai pas présenté comme absent chez elles. Le palmarès 2026 de l'App Store n'a été vu qu'en extraits de presse, sans suivi d'habitudes parmi les gagnants cités.
- **Les avis sont partiels.** Ils viennent de l'App Store (iPhone, États-Unis et France), classés par une seule personne. Reddit et Google Play n'ont pas été lus. Ce sont des parts d'avis mécontents, pas de tous les utilisateurs.
- **Plusieurs études n'ont été lues qu'en résumé**, et aucune ne porte sur une application comme la tienne. Aucune n'isole l'effet d'un bilan hebdomadaire ou d'une grille annuelle.
- **Aucun vrai téléphone n'a servi.** Restent à essayer : le geste retour, le clavier à l'écran, la vibration, l'installation, les notifications, les lecteurs d'écran, Safari et Firefox.
- **L'ordre des lots est mon jugement.** Aucune source ne classe ces détails par effet mesuré.

## Conclusion

Tu n'as pas un retard de fonctions à rattraper. Une bonne partie de ce que les meilleures ont ajouté en 2026 existe déjà chez toi, sans abonnement ni compte. Si tu ne fais qu'une chose, fais le lot 1 : une application qui garde tes données sur ton seul appareil doit d'abord prouver qu'elle ne perd rien. Chaque règle posée ensuite rendra la suivante plus simple, parce qu'elle servira à tous les formulaires à la fois.
