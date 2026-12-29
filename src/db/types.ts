/**
 * Modèle de données (cf. CLAUDE.md).
 * Les types sont définis ici, indépendamment de Dexie, pour rester réutilisables
 * par la logique métier pure (lib/) sans dépendance à la couche persistance.
 */

/** 0 = dimanche … 6 = samedi — aligné sur `getDay()` de date-fns. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Fréquence d'une habitude :
 * - DAILY : tous les jours
 * - SPECIFIC_DAYS : certains jours de la semaine
 * - TIMES_PER_WEEK : `times` fois (1 à 6) du lundi au dimanche, peu importe les
 *   jours. La série compte des séances tenues, comme pour SPECIFIC_DAYS (cf.
 *   `expectedDays`) : même effort, même série, mêmes badges.
 * - TIMES_PER_MONTH : la même chose, du premier au dernier jour du mois.
 * - EVERY_N_DAYS : un jour prévu tous les `every` jours, comptés depuis `from`
 *   (yyyy-MM-dd). Les dates sont fixes : faire l'habitude en retard ne décale pas
 *   la suite, sinon le passé changerait à chaque check-in.
 */
export type Frequency =
  | { type: 'DAILY' }
  | { type: 'SPECIFIC_DAYS'; days: Weekday[] }
  | { type: 'TIMES_PER_WEEK'; times: number }
  | { type: 'TIMES_PER_MONTH'; times: number }
  | { type: 'EVERY_N_DAYS'; every: number; from: string };

/**
 * Mode de suivi d'une habitude :
 * - BOOLEAN : fait / pas fait (comportement historique, validation en un tap).
 * - QUANTITY : une valeur numérique quotidienne (ex. 1.5 L, 5 km, 30 pages),
 *   comparée à un objectif `target` pour déterminer si le jour compte pour le
 *   streak. `inputMode: 'timer'` fige `unit` à des minutes et remplace la saisie
 *   manuelle par un chronomètre start/stop.
 */
/** Étape d'une habitude CHECKLIST. L'`id` est stable et ne change jamais :
 *  c'est lui que les check-ins mémorisent (cf. `HabitLog.checkedItems`), donc
 *  renommer une étape n'efface pas l'historique de ce qui a été coché. */
export interface ChecklistItem {
  id: string;
  label: string;
}

/** Séance découpée en efforts et en repos, en secondes. Le nombre de séries se déduit de
 *  la cible : elle ne compte que l'effort (cf. lib/timer). */
export interface Intervals {
  work: number;
  rest: number;
}

export type TrackingType =
  | { type: 'BOOLEAN' }
  | { type: 'QUANTITY'; unit: string; target: number; inputMode: 'manual' | 'timer'; intervals?: Intervals }
  /** Petite routine cochable, remise à zéro chaque jour (échauffement / cardio /
   *  étirements). Le jour compte quand TOUTES les étapes sont cochées : la cible
   *  vaut donc `items.length`, ce qui laisse `isDayComplete` répondre avec la
   *  même règle « atteint-on la cible ? » que QUANTITY — séries, gels, heatmap,
   *  badges et défis n'ont rien à savoir de ce type. */
  | { type: 'CHECKLIST'; items: ChecklistItem[] };

/** Fréquence qui a cessé de s'appliquer (cf. `Habit.frequencyHistory`). */
export interface PastFrequency {
  frequency: Frequency;
  /** Premier jour (yyyy-MM-dd) où elle ne s'applique PLUS. */
  until: string;
}

/** Période où rien n'est attendu (cf. lib/pauses). Un jour passé en est une d'une
 *  seule journée. */
export interface Pause {
  /** Premier jour en pause (yyyy-MM-dd). */
  from: string;
  /** Jour de reprise, donc NON compris dans la pause. Absent = sans date de fin. */
  until?: string;
}

export interface Task {
  id: string;
  name: string;
  date: string | null;
  note: string;
  createdAt: string;
  completedOn: string | null;
}

export interface Habit {
  trackingVersions?: { from: string; tracking: TrackingType }[];
  archivedFrom?: string;
  archivePeriods?: Pause[];
  id: string;
  name: string;
  /** Emoji représentant l'habitude. */
  icon: string;
  /** Couleur d'accent (hex), choisie par l'utilisateur. */
  color: string;
  frequency: Frequency;
  /**
   * Fréquences précédentes, de la plus ancienne à la plus récente. Un jour passé
   * se juge avec la fréquence en vigueur CE JOUR-LÀ (cf. `expectedDays`) : sans
   * cela, passer de lun/mer/ven à « tous les jours » transformait les anciens
   * jours de repos en jours manqués et effaçait la série. Pendant de
   * `HabitLog.target`, côté calendrier. Absent si la fréquence n'a jamais changé.
   */
  frequencyHistory?: PastFrequency[];
  /** Jours passés et pauses, triés et sans chevauchement. */
  pauses?: Pause[];
  /** Dernier jour prévu (yyyy-MM-dd), compris. Après lui rien n'est attendu, mais
   *  l'historique reste. Absent = sans fin. Même logique d'effacement que `category`. */
  endDate?: string | undefined;
  tracking: TrackingType;
  /** ISO 8601 (`new Date().toISOString()`). */
  createdAt: string;
  archived: boolean;
  /** Rang d'affichage manuel sur l'accueil (cf. lib/habitOrder). Optionnel :
   *  absent sur les habitudes créées avant la fonctionnalité et sur les backups
   *  v1/v2 — le tri retombe alors sur `createdAt`. */
  order?: number;
  /** Catégorie libre (ex. « Santé »), même modèle que `Goal.category`. Sert au
   *  filtre de l'accueil ; optionnelle et sans référentiel imposé. Le
   *  `| undefined` explicite permet au formulaire d'EFFACER la valeur en
   *  édition (Dexie retire la clé quand on update avec `undefined`). */
  category?: string | undefined;
  /** Heure de rappel quotidienne « HH:mm » (heure locale). Absent = pas de
   *  rappel. Notifié par l'app OUVERTE uniquement (pas de backend, cf. CLAUDE.md
   *  — aucune notification push possible appli fermée). Même logique
   *  d'effacement que `category`. */
  reminderTime?: string | undefined;
  /** Organisation personnelle, indépendante de toute notification. */
  moment?: 'morning' | 'afternoon' | 'evening' | 'any' | undefined;
  /** Instant de démarrage (ISO 8601) du SEGMENT de chronomètre en cours, `null`
   *  si rien ne tourne. Un timestamp suffit — l'écoulé se recalcule à la volée
   *  (`now - activeTimerStartedAt`), pas besoin d'un minuteur qui tourne
   *  réellement en arrière-plan : le compte survit à la fermeture de l'onglet.
   *  Toujours présent (jamais `undefined`) pour rester une simple mise à jour
   *  Dexie plutôt qu'un champ optionnel à ajouter/retirer. */
  activeTimerStartedAt: string | null;
  /**
   * Millisecondes déjà accumulées par les segments PRÉCÉDENTS du chronomètre,
   * c'est-à-dire le temps mis en banque à chaque pause.
   *
   * Avec `activeTimerStartedAt`, il encode les trois états sans énumération
   * supplémentaire à tenir cohérente (cf. `timerState`) :
   *   - au repos  : pas de départ, et CHAMP ABSENT ;
   *   - en marche : `activeTimerStartedAt` non null (total = banque + segment) ;
   *   - en pause  : pas de départ, mais champ PRÉSENT — même à 0.
   *
   * C'est la présence qui distingue la pause du repos, jamais la valeur : mettre
   * en pause juste après avoir démarré met 0 ms de côté, et cela reste une pause.
   * Le champ est donc explicitement retiré au démarrage, à l'arrêt et à
   * l'annulation. Absent aussi sur toutes les habitudes d'avant la pause, qui se
   * comportent donc exactement comme avant.
   */
  timerAccumulatedMs?: number;
  timerDays?: Record<string, number>;
}

export interface HabitLog {
  id: string;
  habitId: string;
  /** Jour du check-in au format `yyyy-MM-dd`. Unité métier (streaks, heatmap). */
  date: string;
  /** Instant du dernier changement sur ce log (ISO 8601). Sert à l'horodatage du
   *  fil d'activité ; l'unicité et les streaks restent basés sur `date`. */
  createdAt: string;
  /** Avancement chiffré du jour. `QUANTITY` : valeur cumulée — chaque nouvelle
   *  saisie s'ajoute à l'existante (pas de remplacement), l'unicité (une ligne
   *  par jour) est préservée, seul le total évolue. `CHECKLIST` : nombre
   *  d'étapes cochées, tenu en miroir de `checkedItems` (cf. ce champ).
   *  `0` sur une habitude `BOOLEAN` : le jour n'est PAS fait, il ne porte qu'une
   *  note (cf. `withNote`). */
  value?: number;
  /** Étapes cochées ce jour-là (ids de `ChecklistItem`), habitudes `CHECKLIST`
   *  uniquement. `value` en est le simple compte, écrit dans la même
   *  transaction : tout le reste de l'app (heatmap, stats, anneaux, badges) lit
   *  déjà `value` et n'a donc rien à changer, la seule duplication vivant dans
   *  la fonction d'écriture (cf. `toggleChecklistItem`). */
  checkedItems?: string[];
  /**
   * Cible en vigueur le jour du check-in, FIGÉE à l'écriture — objectif d'une
   * habitude `QUANTITY`, nombre d'étapes d'une `CHECKLIST`.
   *
   * Sans elle, `isDayComplete` relit toujours la cible COURANTE de l'habitude :
   * ajouter une étape à sa routine, ou passer son objectif d'eau de 2 L à 3 L,
   * rendait rétroactivement incomplets des mois déjà validés — série cassée et
   * heatmap vidée, sans le moindre avertissement.
   *
   * Absente sur les check-ins écrits avant ce champ : `isDayComplete` retombe
   * alors sur la cible courante, c'est-à-dire l'ancien comportement. Aucune
   * migration de données n'est donc nécessaire, et rien ne change pour
   * l'historique existant — seuls les nouveaux check-ins figent leur cible.
   *
   * Changer le suivi d'une habitude fige aussi l'ancienne cible sur les check-ins
   * qui n'en ont pas (cf. lib/habitHistory). `0` = validé par sa seule présence,
   * ce que vaut un jour coché du temps où l'habitude était « fait / pas fait ».
   */
  /** Verdict affiché avant modification, cible d’origine inconnue. */
  legacyComplete?: boolean;
  target?: number;
  note?: string;
}

/** Append-only : jamais retiré une fois acquis (cf. CLAUDE.md). Phase 2. */
export interface EarnedBadge {
  id: string;
  habitId?: string;
  badgeType: string;
  /** ISO 8601. */
  earnedAt: string;
}

/**
 * PHASE 5 — objectifs, couche au-dessus des habitudes (cf. docs/plan). Un
 * objectif QUALITATIVE délègue sa progression à une `Habit` existante (réutilise
 * streaks/tracking tels quels) ; les deux autres types ont leur propre mécanique
 * (mesures ponctuelles / jalons cochables), sans dupliquer `Frequency`.
 */
export type GoalPriority = 'low' | 'medium' | 'high';
export type GoalStatus = 'active' | 'completed' | 'abandoned';

export type GoalTracking =
  /** Avec `habitId`, les quantités notées sur cette habitude s'ajoutent d'elles-mêmes aux
   *  relevés (cf. `goalReadings`). */
  | {
      type: 'QUANTITATIVE';
      unit: string;
      startValue: number;
      targetValue: number;
      habitId?: string;
      /** Son unité au moment du lien : la seule trace qui reste si on la supprime. */
      habitUnit?: string;
    }
  | { type: 'QUALITATIVE'; habitId?: string }
  | { type: 'MILESTONES' };

export interface Goal {
  id: string;
  title: string;
  description: string;
  category: string;
  /** yyyy-MM-dd, comme HabitLog.date — jamais de Date ni d'ISO complet pour une date-jour. */
  startDate: string;
  targetDate: string;
  priority: GoalPriority;
  /** Non modifiable après création (cf. GoalForm) : changer de type invaliderait
   *  le lien habitude ou les mesures déjà enregistrées. */
  tracking: GoalTracking;
  status: GoalStatus;
  /** Date locale de clôture ou d’arrêt. Les anciennes clôtures peuvent ne pas en avoir. */
  closedOn?: string;
  /** Une source a été supprimée, sans conserver son identifiant ni son contenu. */
  sourceRemoved?: boolean;
  /** ISO 8601. */
  createdAt: string;
}

/** Étape ponctuelle d'un objectif MILESTONES uniquement (pas de sous-tâches
 *  libres sur les deux autres types — reste fidèle au découpage en 3 types). */
export interface Milestone {
  id: string;
  goalId: string;
  title: string;
  description?: string;
  targetDate?: string;
  done: boolean;
  /** Rang d'affichage, échangé entre voisins pour réordonner (monter/descendre). */
  order: number;
}

/** Relevé ponctuel d'un objectif QUANTITATIVE (ex. un pesage). Pas d'unicité par
 *  jour comme HabitLog : on peut relever plusieurs fois le même jour. */
export interface Measurement {
  id: string;
  goalId: string;
  /** yyyy-MM-dd — jour du relevé. */
  date: string;
  /** ISO — départage stable si plusieurs relevés le même jour. */
  createdAt: string;
  value: number;
  note?: string;
}

/** Révision périodique manuelle (check-in hebdo/mensuel) — jamais de
 *  planification automatique, l'utilisateur déclenche lui-même chaque révision. */
export interface GoalReview {
  id: string;
  goalId: string;
  /** ISO — une révision est un instant, pas juste un jour. */
  date: string;
  note: string;
  newTargetDate?: string;
}

/**
 * Défi mensuel : « N jours de <habitude> en <mois> ». Un cran de gamification
 * au-dessus des badges — la cible et l'échéance sont fixées à la création, la
 * progression est TOUJOURS recalculée depuis les HabitLog (cf. lib/challenges),
 * jamais stockée, comme les streaks et la progression des objectifs.
 */
export interface Challenge {
  id: string;
  habitId: string;
  /** Mois ciblé « yyyy-MM » (heure locale). */
  month: string;
  /** Jours complets à atteindre dans le mois (cf. isDayComplete). */
  targetDays: number;
  /** ISO 8601. */
  createdAt: string;
}

/** Copie de toutes les données, gardée dans l'app (cf. useSnapshots). */
export interface Snapshot {
  /** Jour (yyyy-MM-dd) pour une copie quotidienne, instant ISO sinon : le tri des ids
   *  d'une même sorte est donc celui du temps. */
  id: string;
  /** `before` : prise juste avant un remplacement des données. */
  kind: 'daily' | 'before';
  createdAt: string;
  habits: number;
  habitLogs: number;
  goals: number;
  tasks?: number;
  /** `BackupFile` en JSON. */
  data: string;
}

/**
 * PHASE 4 — section privée chiffrée. Le contenu sensible (nom, valeur, note,
 * texte de journal) est chiffré côté client (cf. `src/lib/vaultCrypto.ts`) avant
 * stockage : `iv`/`cipher` sont les seuls champs qui portent ce contenu, jamais
 * de texte en clair ailleurs que dans les métadonnées explicitement documentées
 * comme telles (dates, présence, statut archivé).
 */
export interface EncryptedPayload {
  /** IV AES-GCM (base64), unique à chaque chiffrement. */
  iv: string;
  /** Texte chiffré (base64). */
  cipher: string;
}

/** Un seul enregistrement (id fixe `'default'`). Ne contient jamais le mot de
 *  passe ni la clé dérivée — seulement de quoi vérifier un mot de passe saisi. */
export interface VaultMeta {
  id: 'default';
  /** Sel PBKDF2 (base64). */
  salt: string;
  /** Chiffré d'une constante connue : sert à valider un mot de passe sans jamais
   *  stocker le mot de passe lui-même. */
  verifier: EncryptedPayload;
}

/** Ligne Dexie d'une habitude privée. L'état du chronomètre reste en clair
 *  (comme `archived`) : un chrono en cours, en pause ou à l'arrêt ne révèle rien
 *  de sensible en soi, seul le nom de l'habitude (chiffré) le ferait. */
export interface StoredPrivateHabit extends EncryptedPayload {
  id: string;
  createdAt: string;
  archived: boolean;
  activeTimerStartedAt: string | null;
  timerAccumulatedMs?: number;
  /**
   * Copie EN CLAIR de l'heure et du rythme, présente seulement s'il y a un rappel :
   * la clé quitte la mémoire dès qu'on sort de la section, un rappel chiffré ne
   * pourrait donc jamais partir. Compromis choisi par l'utilisateur. La vérité
   * reste dans le blob ; rien d'autre ne doit s'ajouter ici, et l'export du coffre
   * ne l'emporte pas.
   */
  reminder?: { time: string; frequency: Frequency } | undefined;
}

/** Forme déchiffrée de `StoredPrivateHabit.cipher` — identique à `HabitDraft`
 *  (cf. `src/hooks/useHabits.ts`), réutilisé plutôt que redéfini. Les champs de
 *  état et durée totale du chronomètre vivent en clair sur la ligne ci-dessus.
 *  La répartition détaillée `timerDays` reste uniquement dans ce blob chiffré. */
export type PrivateHabitPayload = Omit<
  Habit,
  'id' | 'createdAt' | 'archived' | 'activeTimerStartedAt' | 'timerAccumulatedMs'
>;

/** Ligne Dexie d'un check-in privé. `habitId`/`date` restent en clair
 *  (nécessaires pour `[habitId+date]` et les calculs de streak sans déchiffrer). */
export interface StoredPrivateHabitLog extends EncryptedPayload {
  id: string;
  habitId: string;
  date: string;
}

/** Forme déchiffrée de `StoredPrivateHabitLog.cipher`. */
export type PrivateHabitLogPayload = Omit<HabitLog, 'id' | 'habitId' | 'date'>;

/** Ligne Dexie d'une entrée de journal privé. */
export interface StoredPrivateJournalEntry extends EncryptedPayload {
  id: string;
  createdAt: string;
}

/** Forme déchiffrée de `StoredPrivateJournalEntry.cipher`. */
export interface PrivateJournalEntryPayload {
  text: string;
  /** Habitude privée liée, optionnelle. */
  habitId?: string;
}

/** Entrée de journal privé une fois déchiffrée en mémoire. */
export interface PrivateJournalEntry {
  id: string;
  createdAt: string;
  text: string;
  habitId?: string;
}
