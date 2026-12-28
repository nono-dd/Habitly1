# Hability — Étape 06 : recette transversale

Date : 28 décembre 2026. Développement local uniquement. Aucun élargissement du périmètre.

## 1. Écarts confirmés et corrections

| ID | Priorité | Constat | Correction |
|---|---|---|---|
| REC-01 | P1 | Aujourd'hui ignorait les réglages de placement et de regroupement. | `Today.tsx` applique les préférences existantes ; `todayHabitGroups.ts` sépare l'affichage du calcul et garde les quotas flexibles et sessions ouvertes accessibles. |
| REC-02 | P0 | Une pause du chronomètre privé perdait la répartition journalière. | Banque par jour stockée dans le contenu chiffré ; pause, arrêt et annulation atomiques. Arrêt idempotent. |
| REC-03 | P1 | Une notification échouée était marquée comme délivrée ; une préférence locale corrompue pouvait bloquer le contrôle. | `reminderDelivery.ts` protège la lecture, déduplique les tentatives, ne marque que les demandes acceptées et réessaie après échec. |
| REC-04 | P1 | Le moment de la journée était déduit de l'heure du rappel, contrairement à H07. | Moment explicite et facultatif dans le formulaire et la sauvegarde ; regroupement indépendant. Aucune déduction sur l'historique. |

## 2. Règles et choix de mise en œuvre

- Une habitude fixe réalisée peut rester en place, être placée en bas ou être masquée. Le bouton de révélation ne modifie pas la préférence persistée. Les compteurs ne sont pas filtrés et une session active ou en pause reste accessible. Les quotas flexibles restent visibles. Le regroupement ne modifie pas les fréquences ni les rappels.
- Les moments proposés sont Matin, Après-midi, Soir, Sans moment. Une ancienne habitude sans moment explicite reste « Sans moment », même si un rappel est configuré. Le moment privé reste dans le contenu chiffré.
- Le chronomètre privé répartit ses segments aux minuits locaux. Les pauses sont conservées dans `PrivateHabitPayload.timerDays` (jamais en clair dans la ligne stockée). À l'arrêt, la banque est effacée dans la même transaction que les journaux. Une deuxième demande d'arrêt ne double pas les écritures. Une nouvelle demande de démarrage sur une session privée en pause ne la réinitialise pas silencieusement : reprendre ou annuler explicitement. Le comportement public historique de redémarrage explicite reste inchangé.
- Une ancienne session privée dont le total est connu mais dont les dates ne sont pas reconstructibles refuse l'enregistrement automatique et garde sa durée. Le message indique de relever la durée, annuler volontairement la session et saisir les durées aux dates correspondantes. Pas de date inventée. La sauvegarde privée vérifie les métadonnées du chronomètre et la cohérence entre le total et la banque chiffrée si elle existe ; les anciennes sessions sans banque restent importables.
- Les rappels restent limités à l'application ouverte ; acceptation de la requête par le navigateur ne signifie pas affichage avéré par l'OS. Déduplication dans un onglet et persistance des clés acceptées ; entre onglets, les tags de notification restent la protection OS, sans garantie de livraison unique globale. Si le stockage des clés échoue, le secours en mémoire ne survit pas au rechargement.
- La section 04A et le suivi de durée prévoient des réalisations supplémentaires. Le plafond historique du chronomètre par session n'est pas changé lors de cette correction d'intégrité ; vérifier séparément son adéquation avec P-02. Aucun autre arbitrage métier implicite.

## 3. Vérifications exécutées

- Reproduction du défaut privé avant correction : le test de répartition autour de minuit échouait (banque journalière absente du contenu déchiffré).
- Suite ciblée finale : **120/120 tests, 8 fichiers** (`usePrivate.db`, `useHabits.db`, `integrity.db`, `privateBackup`, `backup`, `moments`, `todayHabitGroups`, `reminderDelivery`). Le test d'échec des badges produit volontairement un message d'erreur ; il réussit. Une régression transitoire sur le redémarrage public a été corrigée avant cette suite. Vérifications : répartition 2 puis 3 minutes sur deux jours, arrêt répété, session ancienne sans dates conservée puis annulation, stockage chiffré, non-répétition des rappels et reprise après un échec, compteurs et préférences.
- `npm run build` : réussi (TypeScript, Vite, service worker). JS d'entrée : 448,38 kB minifié / 146,06 kB gzip. Avertissement non bloquant : données de compatibilité Browserslist anciennes ; aucune dépendance mise à jour sans contrôle.
- ESLint ciblé sur les composants, hooks, utilitaires et tests modifiés : réussi.
- Tests Playwright des préférences : **2/2 réussis** sur le build actuel, masquage/réaffichage avec compteurs inchangés et persistance du regroupement par moment indépendant de l'heure de rappel.
- Test complémentaire de restauration de la banque chiffrée et refus d'un total altéré : **11/11** dans `integrity.db.test.ts`, dont 10 déjà présents dans la suite de 120 et un nouveau. Total de ces sélections : 121 tests distincts réussis.
- Régression Chromium : **20/21** au premier passage. Création, accessibilité, intégrité, notifications, PWA et Aujourd'hui. Le scénario de cinq ans d'historique a dépassé le délai de 30 s pendant l'injection (avant les assertions produit). Relance isolée avec 90 s pour inclure le coût de l'injection, sans réduction des assertions : **1/1 réussi** (environ 1,1 min au total, 29 200 réalisations, accueil 3 015 ms, progression 689 ms). Ces mesures locales incluent la navigation et les attentes de test ; elles ne représentent ni un appareil mobile réel ni un objectif de performance garanti. Au total, 23 parcours distincts réussis sur ce build, dont les deux vérifications de préférences, mais pas une suite générale sans échec au premier passage.
- Journaux temporaires : `node_modules/hability-phase6-{build,targets,lint,e2e,restore,e2e-regression,volume}.log`.

## 4. Suite et limites

La recette complète reste ouverte. Ne pas additionner des résultats sur des builds différents comme s'il s'agissait d'une seule exécution. Sur les 21 cas Chromium non qualifiés du journal 05, deux sont corrigés et vérifiés sur le nouveau build ; les autres doivent être examinés individuellement. Relancer Vitest complet, sans navigateur en parallèle, en conservant le résultat exact. Vérifier les anciens parcours d'historique, les dates/quota, le clavier et les captures correspondantes aux maquettes validées ; contrôler le focus lorsque les lignes changent de groupe. Les prochains tests doivent conserver les assertions métier et non simplement remplacer les anciens tests par des tests plus permissifs.

**Arrêt automatique du chronomètre — corrigé le 28 décembre :** un refus d'écriture en arrière-plan affiche une alerte nommant l'habitude avec « Réessayer », conserve la session, ne joue pas le son et réessaie toutes les 30 s (`useTimerAutoStop.test.tsx`, panne injectée). Le panneau de saisie attend désormais le même résultat au lieu d'annoncer une réussite. Le plafond historique à l'objectif est à confronter à P-02. Ce second point reste ouvert.

### Plan de reprise des 19 cas historiques non qualifiés

Les noms ci-dessous proviennent du résultat du journal 05, pas d'une nouvelle exécution :

| Groupe | Nombre | Vérification à préserver |
|---|---:|---|
| `bureau.spec.ts` | 8 | Grille historique, correction d'une date passée, maintien de la date au redimensionnement, réordonnement et défilement. Vérifier d'abord où ces fonctions vivent dans la nouvelle navigation. |
| `fluidite.spec.ts` | 4 | Retour au même contexte, accès à la création, gestes tactiles, mouvement réduit. Distinguer les anciennes animations supprimées des comportements toujours requis. |
| `lot5.spec.ts` | 2 | Fréquence tous les X jours et fin ; raccourcis de clavier/annulation et navigation. |
| `reperes.spec.ts` | 2 | État du choix actif et mouvement réduit sur écran étroit ; ancien indicateur à requalifier, pas la visibilité du choix. |
| `retours.spec.ts` | 3 | Retour sans perdre de note, protection des formulaires modifiés, confinement du retour dans le coffre privé. |

Priorité de reprise : les trois retours, la correction de dates passées et le raccourci d'annulation (intégrité) avant les détails de présentation ou d'animation. Rejouer la suite complète après qualification. Ne pas déduire d'un échec de sélecteur qu'une règle métier est respectée ou violée.

Vérifications hors environnement : Safari/iOS, Firefox, téléphone physique, lecteur d'écran réel et restauration d'une copie historique représentative. Aucun essai sur des données personnelles réelles, aucune publication, aucun commit. La qualification de release reste bloquée tant que les preuves manquent.
