# Hability — Module 06 : Confidentialité

**Version :** 0.2 — décisions CF01 à CF12 et accès par le menu personnel approuvés ; conception de sécurité et tests restants  
**Date :** 26 décembre 2026  
**Périmètre :** exigences fonctionnelles de confidentialité, limites de protection, parcours de coffre et garanties transversales ; aucune modification du code ni validation de sécurité technique.  
**Dépendances :** modules [Habitudes](HABILITY-01-Specifications-fonctionnelles-Habitudes.md), [Objectifs](HABILITY-02-Specifications-fonctionnelles-Objectifs.md), [Tâches](HABILITY-03-Specifications-fonctionnelles-Taches-ponctuelles.md), [Aujourd'hui](HABILITY-04-Specifications-fonctionnelles-Aujourdhui.md), [Progression](HABILITY-05-Specifications-fonctionnelles-Progression.md).

## 0. Vision et décisions

Hability conserve un espace privé facultatif, compact, destiné aux habitudes sensibles et au journal personnel. Il ne constitue pas une seconde application complète. Les « données ordinaires » sont les données locales hors coffre ; elles ne sont pas nécessairement publiées, mais ne bénéficient pas du chiffrement spécifique au coffre. Le terme technique « public » des autres spécifications désigne ce périmètre ordinaire et ne signifie pas accessible sur Internet.

| ID | Décision approuvée | Sections |
|---|---|---|
| CF01 | Espace privé facultatif et discret, sans nouvel onglet principal. | 1 |
| CF02 | Périmètre limité aux habitudes privées et au journal. | 1, 3 |
| CF03 | Renforcer le mot de passe et les paramètres de dérivation après vérification. | 2 |
| CF04 | Chiffrement local et minimisation des métadonnées en clair. | 2 |
| CF05 | Verrouillage automatique en situation sensible ou après inactivité. | 2 |
| CF06 | Règles d'habitudes communes, données isolées. | 3 |
| CF07 | Rappels privés par défaut seulement en contexte déverrouillé. | 3 |
| CF08 | Aucune divulgation dans les résultats ou notifications ordinaires. | 4 |
| CF09 | Transfert ordinaire vers privé explicite et sécurisé. | 4 |
| CF10 | Sauvegardes séparées, contrôle d'intégrité avant restauration destructive. | 5 |
| CF11 | Changement de mot de passe, archivage et suppression définitive. | 2, 3, 5 |
| CF12 | Fiabilité, limites explicites et vérifications de sécurité. | 6–8 |

Les douze orientations et l'option A d'accès par le menu personnel (PCF-01) sont approuvées. Le placement graphique précis de l'accès, certains délais, la conception des transitions et les choix cryptographiques restent à confirmer et tester. Le coffre est facultatif : aucune obligation de création d'un secret pour utiliser l'application ordinaire.

## 1. Accès et expérience utilisateur

### 1.1. Accès approuvé depuis Aujourd'hui (CF01 / PCF-01)

L'accès actuel est Réglages → Notes. L'accès principal validé (option A) est **Aujourd'hui → menu personnel/profil → Espace privé**. Le menu personnel est accessible depuis un avatar, des initiales ou un bouton de profil discret placé dans l'en-tête ; il ne nécessite pas de compte réseau. Sur ordinateur, la même action est accessible depuis le menu personnel de l'en-tête ou de la navigation latérale. Réglages peut conserver un accès secondaire et les paramètres de confidentialité, mais ne doit pas être le passage obligatoire. Ne pas ajouter de cadenas direct sur l'accueil ni exiger un geste caché permettant d'ouvrir le coffre.

| ID | Exigence / proposition d'expérience |
|---|---|
| PRIV-U01 | Ne pas ajouter d'onglet principal ni de widget d'activité privée dans Aujourd'hui. Conserver Aujourd'hui, Objectifs et Progression comme destinations principales. |
| PRIV-U02 | Offrir un accès principal depuis le menu personnel, en deux actions accessibles, sans recherche dans les réglages. L'entrée « Espace privé » est présente indépendamment de l'existence d'un coffre, sans badge, compteur, état verrouillé/déverrouillé ni indice des données stockées. |
| PRIV-U03 | L'entrée ouvre exclusivement la porte d'accès du coffre : création facultative si absent, authentification si présent et verrouillé. Même si l'utilisateur connaît l'adresse interne, il ne contourne pas le contrôle d'accès. |
| PRIV-U04 | Un accès discret ne doit pas dépendre d'un geste secret, d'un appui long caché ou d'un code de navigation seul. Une éventuelle alternative de raccourci n'est jamais une protection de sécurité. |
| PRIV-U05 | Utiliser un libellé clair une fois le menu ouvert, sans afficher de contenu privé en arrière-plan, dans un aperçu de menu, un titre de notification ou un compteur public. Le choix du pictogramme, de l'intitulé final et de la position est une proposition de design à confirmer avec le module Aujourd'hui. |
| PRIV-U06 | Si le coffre est ouvert, afficher une action de verrouillage identifiable et le contexte privé. Le retour au menu ordinaire verrouille le coffre. |

Le principe de discrétion porte sur le contenu et l'activité, non sur la promesse de cacher à tout prix l'existence de la fonctionnalité. Un badge de cadenas permanent sur le tableau de bord ou un geste secret exclusif n'est pas recommandé. Les utilisateurs qui n'utilisent pas le coffre ne rencontrent aucun obstacle supplémentaire dans leur usage quotidien.

### 1.2. Périmètre des données

| Fonction | Espace ordinaire | Espace privé |
|---|---|---|
| Habitudes et réalisations | Oui | Oui, avec règles de suivi communes et données isolées |
| Notes associées | Oui | Oui, chiffrées |
| Journal personnel | Pas de nouveau module imposé | Oui, texte facultativement lié à une habitude privée |
| Objectifs, tâches et défis | Oui dans leurs modules respectifs | Non dans le périmètre validé |
| Statistiques et badges ordinaires | Oui | Pas de contribution aux agrégats ordinaires ni de second système de badges |

Une vue simple Habitudes / Journal reste suffisante. Le coffre permet le suivi des habitudes privées sans imposer une duplication de tous les écrans Progression et Objectifs. Les données privées restent isolées même lorsque l'espace est déverrouillé.

## 2. Protection, secret et sessions

### 2.1. Limites de protection

Le coffre protège les contenus sensibles chiffrés au repos dans le stockage local lorsque le secret est adéquat et que la clé n'est pas disponible. Il ne promet pas de protection absolue contre un appareil compromis, un code malveillant exécuté dans le contexte de l'application, la capture de l'écran pendant le déverrouillage, ni une ancienne copie déjà exportée. Le stockage ordinaire et ses sauvegardes ne sont pas chiffrés par le coffre. La discrétion visuelle du point d'accès n'est jamais assimilée au chiffrement ou à l'authentification.

### 2.2. Création et changement du mot de passe

| ID | Exigence |
|---|---|
| PRIV-C01 | Expliquer la protection et ses limites avant la création ; la création est volontaire et requiert la confirmation du secret. |
| PRIV-C02 | Exiger une phrase de passe suffisamment robuste. Proposition retenue pour la conception : au moins 15 caractères pour un nouveau secret, espaces autorisés, saisie compatible avec collage/gestionnaires de mots de passe, sans règles arbitraires de composition. Ne pas verrouiller définitivement les anciens utilisateurs dont le secret est plus court ; proposer une mise à niveau authentifiée. |
| PRIV-C03 | Ne jamais persister le mot de passe ou une clé déchiffrante en clair, ni les faire apparaître dans les journaux, notifications ou exports. Permettre de déverrouiller uniquement après vérification. |
| PRIV-C04 | Autoriser le changement de mot de passe à partir du secret actuel authentifié ; rechiffrer les données ou adapter leur protection par une opération cohérente, validée et réversible en cas d'échec. Un changement de mot de passe ne modifie pas les anciennes copies déjà exportées. |
| PRIV-C05 | Expliquer qu'aucune récupération sans secret n'est prévue. Une sauvegarde chiffrée ne récupère pas un mot de passe oublié. Si l'utilisateur choisit de recréer un coffre, confirmer explicitement la perte de l'ancien et des données locales concernées ; aucune réinitialisation destructive silencieuse. |
| PRIV-C06 | Éviter les essais involontaires répétés et gérer les opérations cryptographiques asynchrones ; un éventuel délai côté interface ne doit pas être présenté comme protection suffisante contre des tentatives hors ligne sur une copie du coffre. |

Constat : `vaultCrypto.ts` utilise AES-GCM 256, PBKDF2-SHA256 (300 000 itérations), sel aléatoire et IV aléatoire ; `PrivateGate.tsx` accepte quatre caractères au minimum. Réexaminer les paramètres de dérivation, leur versionnement, la migration et le coût sur les appareils de référence avant de retenir une configuration. Le guide OWASP Password Storage fournit un point de comparaison de 600 000 itérations pour PBKDF2-SHA256 dans son contexte de stockage des mots de passe ; ne pas considérer ce chiffre comme une validation automatique du coffre. La recommandation de 15 caractères du NIST concerne les secrets utilisés comme facteur d'authentification unique ; elle sert ici de repère de conception, pas de déclaration de conformité du produit. Aucun algorithme nouveau ou numéro de schéma n'est imposé dans cette spécification.

Références consultées pendant l'audit : [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [NIST SP 800-63-4 FAQ](https://pages.nist.gov/800-63-4-Implementation-Resources/faqs/index.html), [MDN Web Crypto API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API), [MDN Cross-site scripting](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS).

### 2.3. Métadonnées, intégrité et stockage

| Données | Exigence fonctionnelle |
|---|---|
| Intitulés, notes, journal, valeurs et configuration sensible | Chiffrés au repos ; jamais présents dans les données ordinaires. |
| Dates, état d'archivage, identifiants, rythme de réalisation et chronométrage | Minimiser les métadonnées lisibles ; chiffrer celles dont le maintien en clair n'est pas justifié. Dresser une liste documentée des exceptions et de leurs risques avant implémentation. |
| Notifications et rappels | Ne pas persister une copie ordinaire du nom, rythme ou heure privée pour permettre les rappels verrouillés par défaut. |
| Paramètres cryptographiques, identifiants techniques nécessaires | Seulement le minimum requis pour retrouver et vérifier les données ; valider intégrité, format et provenance des enregistrements. |

Le chiffrement ne doit pas conduire à de faux états vides : un échec de déchiffrement doit être distingué du coffre vide, du chargement et du mauvais mot de passe. Ne pas continuer en écrasant un enregistrement dont le déchiffrement ou l'authentification a échoué. Les métadonnées nécessaires doivent être documentées et protégées contre les incohérences ; le schéma, les mécanismes d'authentification de métadonnées et les migrations seront définis lors de la conception de sécurité.

### 2.4. État de session

| Situation | Comportement |
|---|---|
| Première ouverture sans coffre | Proposition de création, retour possible sans action. |
| Coffre existant fermé | Authentification, aucune donnée déchiffrée affichée. |
| Verrouillage manuel ou sortie volontaire | Masquer la vue privée, fermer les formulaires et retirer les références à la clé et aux objets déchiffrés de l'état applicatif, sans promesse d'effacement physique immédiat de la mémoire du navigateur. |
| Rechargement/fermeture de l'application | Nouveau déverrouillage nécessaire. |
| Inactivité prolongée | Verrouillage automatique ; proposition de départ cinq minutes, à tester sur les usages. |
| Passage en arrière-plan, veille, retour d'onglet | Masquer les informations sensibles dès que possible, recalculer la validité de session au retour ; proposition de politique prudente : verrouillage au passage en arrière-plan, sous réserve des contraintes de plateforme. Ne pas promettre de protéger les captures externes déjà réalisées. |
| Import, changement de secret ou reset du coffre | Invalider les anciennes sessions et opérations privées ; demander le déverrouillage correspondant à l'état nouveau. |

Empêcher les opérations tardives (déchiffrement, sauvegarde, requête ou retour asynchrone) de restaurer un état sensible après verrouillage. Vérifier les situations multi-onglets et empêcher qu'une ancienne session écrive dans un coffre remplacé ou modifié. Un verrouillage ne doit jamais être différé indéfiniment à cause d'un formulaire non enregistré ; prévoir un traitement sûr du brouillon, sans le persister en clair. Le contenu en cours de saisie doit être enregistré explicitement ou écarté de manière compréhensible, sans perte silencieuse évitable.

## 3. Habitudes privées, journal et rappels

| ID | Exigence |
|---|---|
| PRIV-H01 | Réutiliser les règles du module Habitudes : quatre modes, cinq fréquences, cibles historiques, effort partiel, bonus, pauses, corrections et quotas ajustés lorsque leur implémentation privée est disponible. Ne pas conserver un moteur de régularité contradictoire. |
| PRIV-H02 | Consulter, créer, modifier, terminer, corriger, archiver, réactiver et supprimer les habitudes privées en contexte authentifié. L'archivage préserve les données et l'historique ; la suppression retire les données et références propres dans le coffre actif. |
| PRIV-H03 | Permettre des notes et entrées de journal privées, avec date et lien facultatif vers une habitude privée. La suppression d'une habitude traite la référence du journal sans effacer arbitrairement une entrée autonome ; la suppression du journal lui-même exige une action appropriée. |
| PRIV-H04 | Conserver un affichage sobre des efforts et de l'état/progression dans l'espace privé, sans second catalogue de badges ni agrégation ordinaire. |
| PRIV-H05 | Respecter la règle d'une seule session de chrono ouverte à la fois à l'échelle de l'application, même si le chrono est en pause, sans révéler le nom ou l'activité d'une habitude privée dans le contexte ordinaire. |
| PRIV-H06 | Pour une sortie volontaire avec chrono privé ouvert, proposer de le terminer ou l'annuler avant le retour ordinaire ; en cas de verrouillage automatique, protéger les segments déjà acquis de manière chiffrée et terminer l'exécution active ou préparer une récupération sûre. Ne pas laisser un chrono privé non protégé fonctionner ou bloquer de manière révélatrice les actions ordinaires. Une récupération de segment non encore crédité ne doit ni démarrer un deuxième chrono ni créditer deux fois. Les détails transactionnels du verrouillage forcé et de la clôture restent à vérifier avant activation. |
| PRIV-H07 | Les corrections durées/quantités, minuit, les reprises et l'idempotence suivent P-01 Habitudes ; une session privée ne publie aucun identifiant, valeur ou état dans les vues ordinaires. |
| PRIV-H08 | Si des données privées existantes sont incompatibles avec les nouvelles règles, préserver les originaux et signaler l'impossibilité de reconstruction. Aucun ajout d'informations historiques inventées. |

### Rappels — CF07

Dans le périmètre validé, les rappels privés ne sont activables que dans le contexte authentifié ; les alertes affichées sont génériques, sans nom, note, rythme, quantité, état ou lien révélateur. Pas de rappel privé ordinaire pendant le verrouillage par défaut, pas de copie en clair du planning privé uniquement pour assurer ce rappel. La règle d'évaluation doit tenir compte du véritable mode de suivi : un log partiel ou une note seule ne marquent pas la réussite. Respecter pauses et fin de l'habitude.

Informer avant toute migration de rappels privés existants qui ne fonctionneront plus coffre verrouillé. Une future option de rappel générique verrouillé nécessite une décision spécifique, un consentement explicite, un examen des métadonnées et des risques, et n'est pas promise par CF07. Aucune promesse de notification lorsque la PWA est fermée si la plateforme actuelle ne la supporte pas. Ne pas laisser des notifications privées antérieures visibles après clôture lorsque leur retrait est maîtrisable ; les notifications déjà vues/copiées ne peuvent être garanties effacées.

## 4. Isolation entre modules et transfert ordinaire → privé

### 4.1. Règles de confidentialité

| Relation | Décision |
|---|---|
| Habitude ordinaire → objectif ordinaire | Autorisée selon HABILITY-02. |
| Habitude privée → objectif ordinaire | Interdite même déverrouillée, lien de soutien comme contributif. |
| Habitude privée → Progression/badges/activité ordinaire | Interdite, y compris effets de compteurs indirects, notifications et traces identifiantes. |
| Habitude privée → tâche ordinaire | Aucune liaison ou création automatique exposant la source. |
| Habitude privée → journal privé | Autorisée, en contexte authentifié. |
| Objectifs ou tâches privés | Hors périmètre. |

Les paramètres, messages, erreurs, recherches, listes, copies locales, restauration, exports et agrégats ordinaires ne doivent pas contenir de données privées. L'état déverrouillé n'autorise pas la diffusion vers le contexte ordinaire. Le terme « aucune divulgation » concerne les surfaces que l'application maîtrise ; il ne promet pas qu'une personne ayant déjà vu un résultat ou conservé une copie ancienne ne pourra rien déduire d'une variation ultérieure. Les données ordinaires indépendantes restent disponibles, même si une preuve dépendante doit être retirée pour confidentialité.

### 4.2. Transfert explicite — CF09

**Proposition de parcours :** depuis une habitude ordinaire, choisir « Déplacer vers l'espace privé », ouvrir la porte d'accès et authentifier/créer le coffre, montrer les conséquences sans conserver de trace ordinaire supplémentaire, puis confirmer.

| ID | Exigence |
|---|---|
| PRIV-X01 | Vérifier que la source est accessible, que le coffre est authentifié et que les données nécessaires peuvent être transférées. Informer sur la rupture des liens ordinaires, le résultat des objectifs, les badges et les anciennes sauvegardes. |
| PRIV-X02 | Protéger la configuration, les réalisations, dates, règles historiques et notes de l'habitude selon la protection privée cible, sans inventer ni perdre de données. Traiter explicitement les sessions chrono et rappels concernés. |
| PRIV-X03 | Retirer de la base ordinaire les données sources, liens de soutien/contributifs, badges dépendants, notifications gérables, projections, index, historiques et références susceptibles de révéler l'habitude. Recalculer les agrégats et conserver les objectifs indépendants. |
| PRIV-X04 | Appliquer P-OBJ-06/A-OBJ-04 : un objectif clôturé reste clôturé ; si sa preuve ordinaire ne suffit plus, afficher un résultat non vérifiable sans révéler la source devenue privée. Ne pas conserver de copie cachée des contributions pour maintenir un taux. |
| PRIV-X05 | Traiter les copies automatiques locales et instantanés ordinaires qui contiennent l'habitude : retrait ou assainissement vérifiable avec avertissement sur la portée, et sans laisser une restauration ordinaire silencieuse annuler le transfert. Les copies exportées auparavant hors contrôle de l'application nécessitent une information claire ; leur effacement n'est pas garanti. |
| PRIV-X06 | Le transfert est une opération cohérente tout ou rien du point de vue utilisateur : en cas d'échec, garder un état récupérable et ne pas confirmer qu'une donnée est privée alors qu'une trace ordinaire non traitée subsiste. L'opération ne doit pas être proposée avant disponibilité de ces garanties. |
| PRIV-X07 | Le retour privé → ordinaire n'est pas automatique et n'est pas requis par CF09. Une éventuelle déclassification future nécessiterait un accord explicite et une conception séparée ; aucun ancien lien ordinaire ne serait rétabli silencieusement. |

Le transfert ne consiste pas en un changement de simple drapeau dans une table. Le traitement précis des copies, de la preuve historique agrégée et de la cohérence de restauration doit faire l'objet de tests de confidentialité. Une suppression privée ou ordinaire n'efface jamais d'office un objectif indépendant ou une tâche autonome.

## 5. Sauvegardes, restauration, suppression et récupération

### 5.1. Deux périmètres distincts

| Sauvegarde ordinaire | Sauvegarde privée |
|---|---|
| Habitudes ordinaires, objectifs, tâches et historiques associés, profil et données ordinaires selon les règles de l'application. | Contenu du coffre chiffré, paramètres nécessaires à son déverrouillage et métadonnées minimales validées. |
| Aucun contenu, référence ou projection privée. | Ne déchiffre pas le contenu pour écrire le fichier ; format distinct, identifiable à l'import. |
| Restauration ordinaire ne modifie pas le coffre privé. | Restauration privée ne modifie pas les données ordinaires. |

L'interface doit signaler que la sauvegarde ordinaire n'inclut pas le coffre, sans révéler si un coffre contient des données. Ne pas appeler « sauvegarde complète » un export qui omet le coffre sans le préciser. Les copies automatiques du périmètre ordinaire respectent cette séparation, y compris les tâches. Une sauvegarde privée chiffrée ne doit pas contenir de contenu déchiffré ni de métadonnées superflues. Assurer un export cohérent : métadonnées du coffre et données exportées appartiennent au même état, y compris pendant changement de secret ou écriture concurrente.

### 5.2. Restauration privée — CF10

| Étape | Garantie |
|---|---|
| 1. Sélection | Reconnaître le format distinct ; valider structure, version, paramètres, tailles et références ; ne pas écraser le coffre actuel. |
| 2. Secret d'origine | Demander le secret permettant d'ouvrir le fichier ; mauvais secret ou erreur de format n'altèrent pas les données locales. |
| 3. Contrôle | Vérifier l'intégrité/déchiffrabilité des enregistrements inclus et la cohérence des identifiants, types et références. Ne pas considérer une simple validation de structure comme restauration vérifiée. |
| 4. Protection de l'existant | Préserver une copie vérifiée et sûre du coffre actuel si présent ; expliquer que l'import remplace, ne fusionne pas automatiquement. Exiger confirmation explicite. |
| 5. Remplacement | Réaliser une opération transactionnelle ou équivalente, récupérable si échec ; invalider les anciennes sessions et clés, redemander l'authentification. |
| 6. Résultat | Confirmer après vérification de cohérence ; en cas d'erreur, garder le coffre précédent disponible ou une procédure de restauration vérifiée. Ne pas afficher une liste vide comme réussite. |

Le fichier privé peut être lié à l'ancien mot de passe après changement de secret. L'utilisateur doit disposer de ce mot de passe pour le restaurer ; ne pas promettre que le nouveau secret ouvre automatiquement l'ancienne copie. La récupération sans secret n'est pas fournie. Ne pas demander de transmettre le mot de passe à un serveur ou au support.

### 5.3. Suppression

Permettre de supprimer définitivement une habitude privée, ses réalisations et ses notes propres après confirmation ; traiter les références du journal sans détruire une entrée indépendante automatiquement. Permettre de supprimer une entrée de journal. Retirer les projections internes associées ; aucune référence ordinaire ne doit exister. La suppression du coffre entier ou la réinitialisation sans ancien secret est une opération distincte et destructive, à confirmation renforcée, sans récupération inventée. Ne pas promettre un effacement physique garanti de la mémoire, du stockage système, des notifications déjà vues ni des copies déjà exportées. Une sauvegarde ou copie locale maîtrisée doit être traitée conformément aux règles d'effacement et informée avant restauration.

## 6. Fiabilité et constats techniques

| ID | Constat du code inspecté | Traitement |
|---|---|---|
| TECH-C01 | `PrivateGate.tsx` accepte un secret de quatre caractères. | Renforcer le parcours et prévoir la migration de secrets anciens. |
| TECH-C02 | `useVault.tsx` verrouille principalement par sortie du sous-arbre et action manuelle ; pas de traitement d'inactivité identifié. | Politique de verrouillage, multi-onglets, invalidation des opérations tardives. |
| TECH-C03 | `StoredPrivateHabit` et `StoredPrivateHabitLog` exposent dates, état/chrono et rappels en clair. | Analyse des métadonnées, minimisation, intégrité et migration. |
| TECH-C04 | `duePrivateReminders` dans `reminders.ts` utilise une présence de log sans connaître la vraie complétion du mode. | Évaluer selon les règles communes lorsque déverrouillé ; pas de rappel verrouillé par défaut. |
| TECH-C05 | `parsePrivateVaultBackup` vérifie principalement la structure avant `importPrivateBackup` ; remplacement transactionnel sans vérifier le déchiffrement préalable. | Authentifier, valider contenu et préserver le coffre avant remplacement. |
| TECH-C06 | Certains hooks de déchiffrement (`usePrivateHabits`, `usePrivateHabitLogs`, `usePrivateJournal`) peuvent retourner un état vide en cas d'erreur. | Distinguer erreur, vide, verrouillé et chargement ; pas d'écriture destructive après erreur. |
| TECH-C07 | Aucun parcours complet de changement de mot de passe identifié. | Conception et tests de changement atomique, versions et anciennes sauvegardes. |
| TECH-C08 | Archivage privé présent, mais suppression définitive de l'habitude privée et ses données non identifiée dans les hooks concernés. | Ajouter le cycle de vie complet conforme aux règles métier. |
| TECH-C09 | Chronos privés et ordinaires distincts ; règle unique P-01 et session verrouillée à coordonner. | Concevoir récupération chiffrée et ordre de verrouillage sans fuite, perte ni double crédit. |

Contrôler également la sécurité du code chargé au sein de la PWA, les injections, la persistance involontaire en clair, les messages d'erreur et journaux, les exports, l'état mémoire et caches, les importations invalides et les courses entre opérations. Réaliser des tests de sécurité ciblés et une revue de conception avant livraison ; aucune garantie de conformité ou de résistance absolue n'est revendiquée par ce document. Le contrôle des métadonnées, paramètres cryptographiques, version de format et migration reste à concevoir et tester. Préserver les données légitimes et prévoir une sauvegarde vérifiée avant toute évolution potentiellement destructive.

## 7. Scénarios d'acceptation — à exécuter ultérieurement

| ID | Scénario | Résultat attendu |
|---|---|---|
| AT-CF-01 | Utilisateur sans coffre ouvre Aujourd'hui | Accès ordinaire immédiat sans obligation de créer un secret ; menu personnel sans indicateur de coffre existant. |
| AT-CF-02 | Ouvrir le menu personnel sur mobile ou ordinateur, avec ou sans coffre configuré | Entrée Espace privé accessible en deux actions depuis Aujourd'hui sans passer par Réglages ; même présentation ordinaire, pas de nouvel onglet principal, état ou contenu privé apparent. |
| AT-CF-03 | Ouvrir directement une route interne du coffre verrouillé | Porte de déverrouillage, aucun contenu déchiffré. |
| AT-CF-04 | Créer un coffre avec phrase de passe trop courte puis conforme | Refus explicite du nouveau secret trop court ; confirmation correcte requise, possibilité de retour. |
| AT-CF-05 | Ancien coffre avec secret court | Déverrouillage ancien préservé, proposition de changement ; pas de suppression ou incompatibilité silencieuse. |
| AT-CF-06 | Mot de passe incorrect | Aucune donnée déchiffrée ni écrasée. |
| AT-CF-07 | Revenir à Aujourd'hui depuis coffre ouvert | Verrouillage, aucun contenu privé apparent, réauthentification pour retour. |
| AT-CF-08 | Inactivité, veille ou arrière-plan selon politique retenue | Masquage/verrouillage attendu ; retour sécurisé, sans session prolongée à tort. |
| AT-CF-09 | Déchiffrement asynchrone achevé après verrouillage | Aucun contenu réaffiché ou clé réinstallée. |
| AT-CF-10 | Deux onglets ; coffre remplacé dans l'un | Ancienne session rendue invalide, aucune écriture avec clé obsolète. |
| AT-CF-11 | Inspection du stockage et d'un export verrouillés | Aucun secret ou contenu sensible en clair ; métadonnées restantes conformes à la liste documentée. |
| AT-CF-12 | Enregistrement chiffré altéré ou impossible à déchiffrer | Erreur distincte d'un coffre vide ; pas de suppression ou réécriture silencieuse. |
| AT-CF-13 | Changer le mot de passe correctement | Nouveau secret ouvre le même contenu, ancien n'ouvre plus le coffre local nouveau ; copies anciennes expliquées. |
| AT-CF-14 | Échec pendant changement de mot de passe | État précédent récupérable ; aucune clé ou donnée partiellement migrée annoncée comme valide. |
| AT-CF-15 | Mot de passe oublié | Aucune récupération fictive ; reset distinct avec avertissement et confirmation destructive. |
| AT-CF-16 | Habitude privée de quantité, effort partiel | Partiel correctement présenté ; pas de réussite complète artificielle. |
| AT-CF-17 | Quota privé interrompu par pause | Même quota ajusté que module Habitudes, aucun impact public. |
| AT-CF-18 | Corriger un jour privé avec ancienne cible | Configuration historique préservée, pas de réinterprétation. |
| AT-CF-19 | Archiver puis réactiver une habitude privée | Historique conservé, aucune contribution ordinaire. |
| AT-CF-20 | Supprimer une habitude privée avec journal lié | Données propres retirées ; référence du journal traitée, entrée autonome conservée. |
| AT-CF-21 | Créer et supprimer une note de journal | Contenu chiffré, suppression contrôlée, aucune trace dans le fil ordinaire. |
| AT-CF-22 | Coffre ouvert, rappeler une routine partiellement réalisée | Évaluer sa complétion réelle ; message générique uniquement. |
| AT-CF-23 | Coffre verrouillé ou habitude privée en pause | Aucun rappel privé par défaut ; aucune copie d'horaire en clair créée pour cet usage. |
| AT-CF-24 | Habitude privée avec chrono ouvert, tentative de démarrer un autre chrono | Une seule session ouverte, pas de deuxième crédit ni divulgation privée. |
| AT-CF-25 | Verrouillage forcé pendant un chrono privé | Segments protégés/retrouvables selon la stratégie validée ; pas de perte silencieuse, double crédit ou état confidentiel public. |
| AT-CF-26 | Tenter de relier une habitude privée déverrouillée à un objectif ordinaire | Refus, aucun lien de soutien ou crédit exposé. |
| AT-CF-27 | Réaliser une habitude privée et déverrouiller/reverrouiller | Compteurs, séries, badges, historiques et exports ordinaires inchangés. |
| AT-CF-28 | Déplacer une habitude ordinaire contributive vers privé | Données transférées intactes ; liens et crédits publics retirés, objectifs préservés et recalculés. |
| AT-CF-29 | Transférer une habitude dont dépend une réussite clôturée | Clôture conservée, preuve recalculée ou non vérifiable, aucune source privée identifiée. |
| AT-CF-30 | Transfert avec snapshot local ordinaire contenant cette habitude | Copies traitées selon politique validée ; ancienne copie exportée signalée hors contrôle. |
| AT-CF-31 | Échec en cours de transfert | État récupérable ; pas de confirmation trompeuse, perte ni duplication publique/privée non traitée. |
| AT-CF-32 | Export ordinaire avec coffre contenant des données | Aucun contenu/référence privée ; limite d'export expliquée. |
| AT-CF-33 | Export privé pendant écriture ou changement de secret | Fichier cohérent, contenu sensible chiffré, aucun secret en clair. |
| AT-CF-34 | Import privé mal formé, mauvais secret ou charge corrompue | Refus avant remplacement, ancien coffre préservé. |
| AT-CF-35 | Import privé valide, coffre actuel présent | Copie préalable protégée, confirmation, remplacement cohérent, authentification d'origine ; données ordinaires intactes. |
| AT-CF-36 | Échec pendant la restauration | Ancien coffre récupérable, aucune restauration annoncée à tort. |
| AT-CF-37 | Restaurer un ancien fichier ordinaire ne contenant pas le coffre | Coffre privé existant inchangé. |
| AT-CF-38 | Ouvrir une ancienne sauvegarde privée après changement du mot de passe | Secret associé à la copie requis ; aucune promesse de récupération via le nouveau secret. |
| AT-CF-39 | Supprimer entièrement le coffre | Confirmation renforcée, sessions invalidées, données locales privées retirées ; limites des anciennes copies expliquées. |
| AT-CF-40 | Tenter des actions privées avant authentification via navigation, retour ou changement d'onglet | Contrôle d'accès effectif, pas de données privées rendues accessibles par le choix de route. |
| AT-CF-41 | Créer, réaliser et consulter hors ligne | Fonctionnement local authentifié sans réseau, aucun transfert externe du secret. |
| AT-CF-42 | Une habitude devenue privée avec badge global, historique et notification antérieure | Surfaces maîtrisées assainies ou isolées ; preuve non vérifiable signalée sans source, limites des anciennes copies/notifications clairement expliquées. |

Ces 42 scénarios décrivent des garanties attendues. Ils ne sont pas des tests exécutés ni un rapport de pénétration. Les tests de sécurité comprendront aussi des cas adversariaux de stockage, import, sessions, intégrité, concurrence et fuites, définis lors de la conception de sécurité.

## 8. Points de conception à confirmer avant v1.0

| Référence | Sujet | Proposition / dépendance |
|---|---|---|
| PCF-01 | Accès discret hors Réglages — option A validée | Menu personnel depuis Aujourd'hui, entrée visible à l'ouverture du menu et identique avec/sans coffre. Seuls le graphisme du bouton, la position exacte, le libellé détaillé et l'éventuel accès secondaire dans Réglages restent à confirmer en maquette. |
| PCF-02 | Secret, cryptographie et métadonnées | Repère de 15 caractères, paramètres de dérivation à benchmarker/versionner, migration et liste minimale de métadonnées à valider techniquement. |
| PCF-03 | Verrouillage et chrono | Confirmer délai et politique arrière-plan, gérer multi-onglets, brouillons et session privée lors du verrouillage forcé en respectant P-01. |
| PCF-04 | Transfert et effacement | Traiter références, anciennes copies maîtrisées, agrégats, badges et preuves historiques ; tester l'opération atomique avant de l'exposer. |
| PCF-05 | Migration du coffre et restauration | Vérifier structure et intégrité/authentification, sauvegarder l'existant, traiter les anciens secrets et rappels sans perte ; définir une procédure sur données représentatives. |

Revoir transversalement les six modules, leurs dépendances et leurs arbitrages provisoires. L'accès PCF-01 est également consolidé dans HABILITY-04 v0.2 ; la confidentialité des sources et résultats doit être alignée avec Objectifs et Progression. La phase de conception technique et d'interface peut s'appuyer sur ces décisions sans les considérer comme une validation de sécurité. Aucun code n'est modifié dans cette phase.
