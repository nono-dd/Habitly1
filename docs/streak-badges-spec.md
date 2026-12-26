# Règles de streak & badges — spec de référence

> Référencé depuis CLAUDE.md. Toute modification d'un seuil ou d'une règle se fait
> ici, pas en dur dans le code ni dans CLAUDE.md.

## Fréquence et "jour attendu"

Trois types de fréquence : `DAILY`, `SPECIFIC_DAYS` (ex : lun/mer/ven) et
`TIMES_PER_WEEK` (ex : 3 fois par semaine, peu importe les jours).
Avec `SPECIFIC_DAYS`, seuls les jours cochés comptent — manquer un jour non concerné
n'a aucun effet sur le streak. `DAILY` est juste le cas où tous les jours sont
attendus.

```ts
// Rend le test à appliquer à chaque jour de l'habitude.
function expectedDays(habit: Habit, byDate: Map<string, HabitLog>) {
  return (date: Date) => {
    const frequency = frequencyInForceOn(date, habit); // cf. ci-dessous
    const done = isDayComplete(habit, byDate.get(date));
    if (frequency.type !== "TIMES_PER_WEEK")
      return isDueOn(frequency, date) && (done || !isPaused(date, habit));
    // TIMES_PER_WEEK : séances encore dues au matin de ce jour
    const missing = frequency.times - completeDaysSinceMonday(date);
    if (missing <= 0) return false;                  // semaine tenue : bonus
    if (done) return true;
    if (weekHasPause(date, habit)) return false;     // cf. « Jours passés et pauses »
    if (weekStartedMidway(date)) return false;       // création, changement de rythme
    return missing > daysLeftAfter(date);            // dernière chance passée
  };
}
```

**`TIMES_PER_WEEK` : une séance est manquée le jour où la semaine devient
impossible à tenir**, pas avant. La semaine va du lundi au dimanche et compte
toujours `times` jours attendus : ceux qui sont faits, puis les manques, qui
tombent en fin de semaine. Trois conséquences voulues :

- la série compte des **séances**, comme pour lun/mer/ven : même effort, même
  série, mêmes gels, mêmes badges — et passer de l'un à l'autre ne l'efface pas ;
- une séance de plus que prévu est un bonus, sans effet sur la série ;
- une semaine prise en route (création, changement de rythme) ne réclame rien.

Sur l'accueil, l'habitude se montre tous les jours (`isOpenDay`) mais n'entre dans
le décompte de la journée que si le jour est fait ou attendu. Les taux par jour de
la semaine l'excluent : ses manques tombant en fin de semaine, le dimanche
passerait à tort pour un mauvais jour.

### Jours passés et pauses

`Habit.pauses` est une liste de périodes `{ from, until? }` (`until` = jour de
reprise, non compris ; absent = sans date de fin). « Passer un jour » est une pause
d'une seule journée : il n'y a donc qu'une règle.

- Un jour en pause **n'est pas attendu** : il n'ajoute rien à la série, ne la casse
  pas et n'use aucun gel. Il sort des taux et du décompte de la journée.
- **Fait quand même, il compte** comme n'importe quel jour fait.
- `TIMES_PER_WEEK` : une semaine touchée par une pause ne réclame rien. Les manques y
  tombent en fin de semaine ; les répartir sur les jours restants ferait surgir après
  coup un oubli *avant* la pause.
- Pas de limite au nombre de jours passés.
- Les rappels se taisent jusqu'à la reprise.
- L'espace privé n'a ni jour passé ni pause.

### Ce qu'un jour a été

`dayStates` (`lib/dayState.ts`) est la seule source de ce que montrent les vues ;
`cellStyle` (`lib/color.ts`) en donne l'apparence. L'aplat de couleur veut dire
« fait », et lui seul : les autres états se distinguent par leur forme.

| État | Quand | Apparence |
| --- | --- | --- |
| fait | jour complet, prévu ou non | aplat de couleur |
| manqué | attendu, pas fait | case vide |
| gelé | attendu, pas fait, sauvé par un gel | case cerclée, flocon |
| passé | prévu, mais en pause | trait |
| rien de prévu | non attendu, ou avant la création | point |
| à faire | attendu aujourd'hui | contour gris |

**Modifier une habitude ne réécrit pas son passé.** Un jour se juge avec la règle
en vigueur ce jour-là :

- *fréquence* : l'ancienne est conservée dans `Habit.frequencyHistory` et continue
  de s'appliquer aux jours d'avant le changement ;
- *suivi* : la cible du jour est figée sur chaque check-in (`HabitLog.target`) ;
  changer de suivi fige l'ancienne sur les check-ins qui n'en ont pas encore
  (`0` pour un ancien « fait / pas fait » : la présence suffit).

## Jour « complet »

Un jour attendu ne compte pour le streak que s'il est **complet**, au sens
suivant — seule source de vérité, réutilisée par le scan ci-dessous, la heatmap et
les stats :

```ts
function isDayComplete(habit: Habit, log: HabitLog | undefined) {
  if (!log) return false;
  return habit.tracking.type === "BOOLEAN"
    ? true                          // BOOLEAN : la seule présence du log suffit
    : log.value >= (log.target ?? habit.tracking.target); // QUANTITY : objectif de ce jour-là
}
```

Un log `QUANTITY` en dessous de l'objectif existe mais ne complète pas le jour —
il ne casse rien de plus qu'un jour sans log (voir la grâce ci-dessous), mais ne
fait pas non plus avancer la série.

## Scan des séries — actuelle, meilleure et gels

Série actuelle, meilleure série et gels de série sont calculés en **un seul
passage chronologique** (premier log → `asOf`), pas par trois fonctions
indépendantes : la réserve de gels dépend de la totalité de l'historique (combien
ont été gagnés, combien dépensés), donc on ne peut ni la reconstituer en repartant
d'une fenêtre récente, ni la calculer séparément de la série. Repartir du milieu du
passé la suppose vide à tort, et casse des séries qui, en réalité, avaient été
sauvées par un gel — écart mesuré en usage réel : 399 jours affichés pour une série
réelle de 1199 jours, le trou ayant été absorbé par un gel jamais rejoué.

`asOf` (par défaut `new Date()`) est un paramètre, jamais un appel à l'horloge en
dur dans la fonction : tout appelant React doit y passer la date de `useToday()`.
Sans ça, un écran ouvert à cheval sur minuit calcule ses séries sur une date
différente du reste de son contenu — et devient impossible à tester sans dépendre
de l'horloge réelle de la machine qui fait tourner les tests.

**Gagner un gel** — tous les `FREEZE_EARN_EVERY` (7) jours consécutifs complets,
+1 gel, plafonné à `FREEZE_BANK_CAP` (2) : un gel gagné réserve pleine est perdu.

**Dépenser un gel** — un jour attendu incomplet *avant* `asOf` consomme un gel s'il
en reste un : le jour ne compte pas dans la série, mais elle ne casse pas et
l'écart est journalisé dans `frozenDays`. Sans gel disponible, la série retombe à 0.

**Grâce sur le jour de référence** — `asOf` lui-même ne casse jamais rien, gel ou
pas : sa journée n'est pas terminée, un jour incomplet à cette date ne compte ni ne
consomme de gel.

```ts
const FREEZE_EARN_EVERY = 7;
const FREEZE_BANK_CAP = 2;

interface StreakScan {
  current: number;
  best: number;
  freezes: number;       // gels en réserve à `asOf`
  frozenDays: string[];  // jours sauvés par un gel, chronologique
}

function scanStreaks(habit: Habit, logs: HabitLog[], asOf = new Date()): StreakScan {
  if (logs.length === 0) return { current: 0, best: 0, freezes: 0, frozenDays: [] };

  const logged = new Map(logs.map(l => [l.date, l]));
  const ref = startOfDay(asOf).getTime();

  let current = 0, best = 0, freezes = 0;
  const frozenDays: string[] = [];
  const isExpected = expectedDays(habit, logged);
  let d = startOfDay(earliestLogDate(logs)); // premier LOG, pas la création de l'habitude

  while (d.getTime() <= ref) {
    if (isExpected(d)) {
      if (isDayComplete(habit, logged.get(toDateKey(d)))) {
        current++;
        best = Math.max(best, current);
        if (current % FREEZE_EARN_EVERY === 0 && freezes < FREEZE_BANK_CAP) freezes++;
      } else if (d.getTime() < ref) {
        // jour attendu incomplet dans le passé : un gel le sauve, sinon la série casse
        if (freezes > 0) { freezes--; frozenDays.push(toDateKey(d)); }
        else current = 0;
      }
      // sinon (jour de référence incomplet) : grâce, sans casser ni consommer
    }
    d = addDays(d, 1);
  }
  return { current, best, freezes, frozenDays };
}

// `getCurrentStreak` / `getBestStreak` ne sont que des raccourcis sur le scan —
// même `asOf`, à faire suivre depuis `useToday()` par tout appelant React.
const getCurrentStreak = (habit: Habit, logs: HabitLog[], asOf = new Date()) =>
  scanStreaks(habit, logs, asOf).current;

const getBestStreak = (habit: Habit, logs: HabitLog[], asOf = new Date()) =>
  scanStreaks(habit, logs, asOf).best;
```

`getHabitStats` regroupe ces quatre chiffres pour l'écran Détail (`current`,
`best`, `total`, `freezes`) en un seul scan plutôt que d'en relancer un par
compteur — `total` compte les jours **complets** (`countCompleteDays`, basé sur
`isDayComplete`), pas simplement `logs.length` : un log `QUANTITY` sous l'objectif
existe sans compter.

### Quand aucune série n'est en cours : le relevé

Une série cassée ne s'affiche jamais « 0 » : un compteur remis à zéro efface des semaines
tenues pour un seul oubli. À sa place, `recentRecord` compte ce qui a été **fait sur les
14 derniers jours attendus** (`RECORD_WINDOW`) : « 13 jours sur les 14 derniers prévus ».

- Jours attendus au sens de `expectedDays` : pauses, repos et jours passés n'y entrent pas.
- Un jour gelé reste un jour non fait. Le gel sauve la série, il ne remplit pas la case.
- Aujourd'hui ne compte que s'il est fait : la journée n'est pas finie.
- `null` si rien n'a été fait dans la fenêtre, ou s'il y a moins de 3 jours attendus.

C'est de l'affichage : ni la série, ni les gels, ni les badges n'en dépendent. La valeur
réelle reste 0 dans `scanStreaks`.

## Jours manqués avant reprise (pour le badge comeback)

Compter les jours calendaires casse pour `SPECIFIC_DAYS` (un écart vendredi → lundi
est normal, pas une pause). Il faut compter les **jours attendus manqués**, pas les
jours calendaires.

```ts
function missedExpectedDaysBeforeLastLog(habit: Habit, logs: HabitLog[]) {
  if (logs.length < 2) return 0;
  const sorted = [...logs].sort((a, b) => a.date.getTime() - b.date.getTime());
  const prev = sorted[sorted.length - 2].date;
  const last = sorted[sorted.length - 1].date;
  let missed = 0;
  for (let d = addDays(prev, 1); d < last; d = addDays(d, 1)) {
    if (isExpected(d)) missed++;
  }
  return missed;
}
```

## Seuils calibrés

```ts
const STREAK_THRESHOLDS = [3, 7, 14, 30, 60, 100, 180, 365]; // jours
const TOTAL_THRESHOLDS  = [1, 10, 50, 100, 250, 500, 1000];  // complétions cumulées
const COMEBACK_MISSED_DAYS = 3;   // jours attendus manqués avant "reprise"
const MULTI_HABIT_THRESHOLD = 3;  // un seul palier, volontairement
```

Justification :
- Streaks : grille plus fine en début de parcours (3/7/14) où la motivation est
  fragile, puis écarts qui s'élargissent (30/60/100/180/365) — un streak déjà long
  n'a plus besoin d'un palier fréquent pour rester motivant.
- Cumul : courbe plus généreuse en bas, volontairement indépendante du streak — elle
  ne pénalise jamais une rupture, donc récompense l'effort total même après un
  redémarrage.
- Comeback : seuil bas (3 jours attendus manqués) pour se déclencher dans la vraie
  vie, mais pas trop bas pour ne pas se confondre avec un simple oubli d'un jour.
- Multi-habitudes : un seul palier (3). Pas de `multi_5`/`multi_10` — gamifier le
  nombre d'habitudes actives pousse au surengagement, contre-productif pour la
  formation d'habitudes durables.

## Catalogue de badges

```ts
const BADGE_CATALOG = [
  ...STREAK_THRESHOLDS.map(n => ({
    id: `streak_${n}`,
    scope: "habit" as const,
    condition: (ctx: BadgeContext) => ctx.currentStreak >= n,
  })),
  ...TOTAL_THRESHOLDS.map(n => ({
    id: `total_${n}`,
    scope: "habit" as const,
    condition: (ctx: BadgeContext) => ctx.totalCompletions >= n,
  })),
  {
    id: "comeback",
    scope: "habit" as const,
    condition: (ctx: BadgeContext) => ctx.missedExpectedDays >= COMEBACK_MISSED_DAYS,
  },
  {
    id: "multi_habit",
    scope: "global" as const,
    condition: (ctx: BadgeContext) => ctx.activeHabitsCount >= MULTI_HABIT_THRESHOLD,
  },
];
```

`BadgeContext` est construit avant évaluation :
- `currentStreak` → `getCurrentStreak` (ou `scanStreaks(...).current`)
- `totalCompletions` → `countCompleteDays` (jours **complets**, pas `logs.length` —
  un log `QUANTITY` sous l'objectif ne compte pas)
- `missedExpectedDays` → `missedExpectedDaysBeforeLastLog`
- `activeHabitsCount` → nombre d'habitudes non archivées

## Règles d'évaluation (à respecter dans l'implémentation)

1. **Append-only** — un badge gagné n'est jamais retiré, même si le streak qui l'a
   déclenché casse ensuite, ou si un log est corrigé/supprimé après coup.
2. **Toutes les règles à chaque fois** — pas de `return` au premier match : un seul
   check-in peut débloquer plusieurs badges d'un coup.
3. **Idempotent** — vérifier dans `EarnedBadge` qu'un badge n'est pas déjà acquis
   avant de tester sa condition.
4. **Déclenchement** — `evaluateBadges(habitId)` tourne en synchrone juste après
   l'insertion d'un `HabitLog`. Les badges `scope: "global"` (comme `multi_habit`)
   s'évaluent après toute création/modification/archivage d'habitude.

Générer les badges par `.map()` sur les tableaux de seuils plutôt que les lister à la
main : ajouter ou retirer un palier devient un changement d'une ligne dans les
constantes, pas une modification du moteur.
