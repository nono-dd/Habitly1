# Règles de streak & badges — spec de référence

> Référencé depuis CLAUDE.md. Toute modification d'un seuil ou d'une règle se fait
> ici, pas en dur dans le code ni dans CLAUDE.md.

## Fréquence et "jour attendu"

Deux types de fréquence pour le MVP : `DAILY` et `SPECIFIC_DAYS` (ex : lun/mer/ven).
Avec `SPECIFIC_DAYS`, seuls les jours cochés comptent — manquer un jour non concerné
n'a aucun effet sur le streak. `DAILY` est juste le cas où tous les jours sont
attendus.

```ts
function isExpectedDay(date: Date, habit: Habit) {
  return habit.frequency.type === "DAILY"
    || habit.frequency.days.includes(getISODay(date)); // 1=lundi ... 7=dimanche
}
```

## Streak actuel

Règle clé : **aujourd'hui ne casse jamais le streak**, même sans check-in — la
journée n'est pas terminée. On remonte les jours attendus depuis aujourd'hui ; le
premier jour attendu manqué *dans le passé* arrête le comptage.

```ts
function getCurrentStreak(habit: Habit, logs: HabitLog[]) {
  const logged = new Set(logs.map(l => toDateKey(l.date)));
  let cursor = startOfDay(new Date());
  let streak = 0;
  let isToday = true;

  while (true) {
    if (isExpectedDay(cursor, habit)) {
      if (logged.has(toDateKey(cursor))) streak++;
      else if (!isToday) break; // jour attendu manqué dans le passé -> streak cassé ici
      // sinon (isToday sans log) : grâce, on continue sans casser ni incrémenter
    }
    cursor = subDays(cursor, 1);
    isToday = false;
  }
  return streak;
}
```

## Meilleur streak (historique)

Pas de cache — rescan complet depuis le premier log jusqu'à aujourd'hui à chaque
appel. À l'échelle perso (quelques milliers de logs max sur plusieurs années),
c'est instantané côté client et ça évite tout bug de désynchro entre une valeur
mise en cache et la réalité des logs.

```ts
function getBestStreak(habit: Habit, logs: HabitLog[]) {
  const logged = new Set(logs.map(l => toDateKey(l.date)));
  if (!logs.length) return 0;
  const today = startOfDay(new Date());
  let best = 0, current = 0;

  for (let d = startOfDay(min(logs.map(l => l.date))); d <= today; d = addDays(d, 1)) {
    if (!isExpectedDay(d, habit)) continue;
    if (logged.has(toDateKey(d))) { current++; best = Math.max(best, current); }
    else if (d < today) current = 0;
  }
  return best;
}
```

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
    if (isExpectedDay(d, habit)) missed++;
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
- `currentStreak` / `totalCompletions` (= `logs.length`) → via les fonctions ci-dessus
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
