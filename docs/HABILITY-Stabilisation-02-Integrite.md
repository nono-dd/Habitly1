# Hability — Journal de stabilisation, étape 02

Date : 28 décembre 2026. Périmètre : intégrité et conservation des données, sans ajout de module, changement de dépendance ni migration destructive. Ce journal prolonge `HABILITY-Stabilisation-01-Coherence.md` et les décisions P-03/P-04/P-07 des spécifications Habitudes.

## 1. Audit et décisions

| ID | Risque constaté dans le code | Décision appliquée |
| --- | --- | --- |
| INT-01 | Identifiants répétés et références à des parents absents acceptés lors de certains imports. | Refuser avant écriture, sans supprimer silencieusement les lignes du fichier. Valider les dates, formes numériques et types essentiels ; conserver les champs historiques facultatifs. |
| INT-02 | Import privé structurel : un fichier dont le mot de passe ou les blocs chiffrés sont incorrects pouvait remplacer le coffre valide. | Exiger le mot de passe d'origine, vérifier le vérificateur et déchiffrer/authentifier chaque bloc en mémoire avant toute transaction de remplacement. Ne pas conserver la clé ni le mot de passe. L'export reste chiffré et transactionnel. |
| INT-03 | Une note autonome annulée pouvait redevenir liée à une habitude supprimée entre les deux gestes. | Préparer à la suppression deux formes chiffrées si liée ; à la restauration, sélectionner celle qui correspond à l'existence réelle du parent. Refuser une restauration si le coffre a changé ou si l'identifiant a déjà été repris. Aucun texte ni clé dans le jeton d'annulation, seulement ciphertexts, identifiant opaque éventuel et identité du coffre. |
| INT-04 | Des écritures tardives pouvaient recréer des défis orphelins ou certaines données privées sous une ancienne clé après changement du coffre. | Contrôler le parent dans la transaction ; vérifier/déchiffrer sous la clé courante avant écriture ; ne pas remplacer un coffre lors d'une création concurrente. |
| INT-05 | Archivage privé sans période historique ; session ouverte pouvant bloquer toutes les autres après archivage. | Enregistrer les dates d'archivage privées dans le blob chiffré, les neutraliser à la réactivation. Refuser un archivage avec chrono ouvert et un démarrage sur habitude archivée/introuvable. Refuser une restauration introduisant plusieurs sessions ouvertes ou une session sur une habitude archivée. |
| INT-06 | Attribution des badges lue et écrite dans des transactions distinctes ; échec secondaire pouvant faire croire à un échec de saisie. | Calcul, vérification et insertion atomiques. Une erreur de badge après une saisie confirmée doit rester secondaire : l'utilisateur ne doit pas répéter le cumul. |
| INT-07 | Une annulation clavier pouvait rester mémorisée après disparition du message ou remplacement de l'écran ; restauration groupée interrompue au premier conflit. | Invalider l'action avec son message ; tenter les restaurations indépendantes et indiquer le nombre réellement restauré. Remplacer `put` par `add` pour les restaurations de relevés et d'étapes, sans écraser une donnée déjà présente. |
| INT-08 | La copie quotidienne pouvait être remplacée par une seconde fenêtre, ou ignorer une base ne contenant que des badges. | Lecture, contrôle de l'unicité journalière, copie et rétention dans une même transaction. Toute table publique non vide justifie une copie. |

## 2. Règles de suppression, archivage et restauration

| Action | Effet retenu |
| --- | --- |
| Archiver une habitude publique ou privée | Conserver ses journaux. Les nouvelles périodes archivées sont historisées ; une session en cours ou en pause doit d'abord être enregistrée ou annulée. La réactivation ne réécrit pas les anciens jours. |
| Supprimer définitivement une habitude publique | Supprimer ses journaux, défis et badges propres en une transaction. Conserver les objectifs liés et leurs relevés indépendants ; détacher la source et recalculer les crédits restants. Conserver les badges globaux historiques. |
| Supprimer définitivement une habitude privée | Supprimer ses journaux chiffrés ; détacher les notes autonomes en conservant leur contenu chiffré. Une erreur de déchiffrement annule la suppression entière. Aucun effet sur les données publiques. |
| Supprimer un objectif | Supprimer ses étapes, relevés, bilans ; ne pas supprimer les habitudes ou tâches indépendantes. Une écriture tardive des enfants d'un objectif supprimé est refusée. |
| Supprimer une tâche | Effacer sa note propre avec elle. Aucune contribution implicite à un objectif ou à la régularité. |
| Restaurer une note privée | Remettre la forme originale si sa source existe ; sinon la variante chiffrée détachée. En cas de coffre différent, refuser plutôt que mélanger les clés. |
| Restaurer une sauvegarde publique | Valider avant toute écriture ; sauvegarder l'état précédent dans la même transaction qui remplace les données. Un ancien fichier sans tâches conserve les tâches locales. Ne touche pas au coffre. |
| Restaurer une sauvegarde privée | Vérifier le mot de passe et les blocs, ainsi que les références structurelles. Si une ancienne note autonome a un lien chiffré orphelin, retirer uniquement ce lien en conservant son texte. Le fichier source reste inchangé. Aucun effet sur les données publiques. |

Les exports et copies antérieurs ne sont pas modifiés par une suppression locale : une restauration explicitement confirmée peut réintroduire des éléments supprimés. Dans la section privée, la réactivation se fait par la liste Archivées : l'annulation globale de l'archivage n'est plus utilisée, car elle nécessiterait de retenir la clé de chiffrement hors de son contexte.

## 3. Fichiers modifiés

- `src/lib/backup.ts` et `privateBackup.ts` : validation référentielle, doublons, champs de base ; liste explicite des métadonnées autorisées en clair dans les fichiers privés.
- `src/hooks/useBackup.ts`, `usePrivateBackup.ts`, `useSnapshots.ts` : intégrité des transactions, lecture cohérente, garde sur les chronomètres, vérification cryptographique à l'import privé.
- `src/hooks/usePrivateJournal.ts` : contrôle du parent, jeton d'annulation chiffré, restauration sans écrasement.
- `src/hooks/usePrivateHabits.ts`, `usePrivateHabitLogs.ts`, `useVault.tsx` : archivage daté chiffré, garde de la clé, lecture de la configuration dans la même transaction que l'écriture du journal, création du coffre sans écrasement.
- `src/hooks/useHabits.ts`, `timerLock.ts`, `useChallenges.ts`, `useBadges.ts` : gardes d'écriture, unicité des sessions et attribution atomique des badges.
- `src/hooks/useNotice.ts`, `useMeasurements.ts`, `useMilestones.ts` : annulation et restauration sans écrasement.
- `src/components/private/PrivateGate.tsx`, `PrivateJournalView.tsx`, `PrivateScreen.tsx`, `src/components/ui/ConfirmDialog.tsx`, `src/App.tsx` : câblage de la confirmation de restauration, de l'archivage et de l'annulation sans clé globale.
- Tests : `integrity.db.test.ts` (scénarios d'intégrité avec fake-indexeddb et Web Crypto), `undo.db.test.ts`, `backup.test.ts`, `privateBackup.test.ts`, `useNotice.test.tsx`, `PrivateGate.test.tsx`, `PrivateJournalView.test.tsx`.

## 4. Vérifications

- Premier passage : 91 / 92 tests ; le seul échec concernait la simulation d'un appel de suppression de note dont la signature avait changé. Correction du mock, pas de suppression d'assertion.
- TypeScript : vérifié après correction de la portée de la clé dans la liste privée archivée.
- Passage ciblé : 127 / 127 tests sur 14 fichiers, avant le dernier test d'échec secondaire de badge.
- Suite complète finale : **1 021 / 1 021 tests réussis, 82 fichiers** (202,47 s). Quatorze nouveaux tests par rapport à l'étape 01.
- Lint ciblé : zéro erreur, deux avertissements React Refresh dans `useVault.tsx` (exports de hooks et composants dans le même module).
- Build de production : réussi, service worker généré, entrée JavaScript minifiée 440,96 kB (143,30 kB gzip). Base Browserslist ancienne signalée, sans modification de dépendance. La différence de taille avec l'étape 01 est de +2,28 kB minifiés ; pas une mesure de performance réelle.
- Parcours Chromium final : **7 / 7 réussis (15,7 s)**. Nouveau parcours `e2e/integrite.spec.ts` (320 px, fichier chiffré fictif, mot de passe erroné puis correct, lecture de la note restaurée), plus régression suppression, tâches et pauses à 320/1280 px. Build local et contexte de navigateur isolé ; aucun stockage personnel n'a été utilisé.

Commandes de reprise : `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`. Journaux bruts temporaires : `node_modules/hability-phase2-*.log`.

## 5. Limites et suite

- Aucune migration automatique, aucune correction arbitraire des anciennes cibles ou des anciennes dates d'archivage privées non reconstructibles. Les sauvegardes publiques orphelines ou invalides sont désormais refusées : prévoir une procédure explicite de récupération sur copie plutôt que jeter des données.
- L'import privé authentifie les blobs AES-GCM, pas l'intégralité des métadonnées en clair (identifiants, dates, état d'archivage) par une signature globale. Ne pas présenter ce contrôle comme une preuve d'authenticité complète du fichier. Une version ultérieure pourrait authentifier les métadonnées avec compatibilité de format.
- La sauvegarde privée de remplacement demeure volontaire : l'utilisateur est averti d'exporter le coffre en place avant écrasement ; les copies automatiques publiques n'incluent jamais le privé. Le navigateur peut supprimer son stockage local, d'où la nécessité d'exports séparés.
- Les sessions déjà ouvertes dans d'anciennes sauvegardes incompatibles sont refusées au lieu d'effacer le temps accumulé. Les sessions privées à cheval sur minuit lors d'une pause doivent encore être examinées spécifiquement, car la banque par jour du chronomètre public n'est pas entièrement portée côté privé.
- Pas de recette exhaustive multi-onglets sur navigateur réel, pas de téléphone physique ; tests de concurrence sur base de test. Pas de déploiement, de commit ou de modification intentionnelle des données personnelles.
- Étape suivante : harmoniser les écrans secondaires et leurs parcours avec les composants validés ; présentation des états incomplets, gestion du retour après action, revue des confirmations et erreurs. Continuer ensuite accessibilité, performance et recette finale.
