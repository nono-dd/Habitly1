# Habit tracker — contexte projet

## Vue d'ensemble
Application web personnelle de suivi d'habitudes avec gamification (streaks, badges,
fil d'activité perso). Mono-utilisateur, pas de comptes, pas de backend — tout vit
côté client.

## Stack
- React 19.2.7 + Vite
- Tailwind CSS v4 — config CSS-first via `@import "tailwindcss"`, plugin
  `@tailwindcss/vite`. Pas de `tailwind.config.js`.
- Dexie.js 4.4.4 (wrapper IndexedDB) + `dexie-react-hooks` (`useLiveQuery` pour le
  re-render réactif)
- date-fns 4.4.0 pour toute la logique de dates
- Recharts 3.9.0 pour les graphiques de stats

## Décisions d'architecture (stables — ne pas remettre en question sans discussion)
- Pas de backend pour le MVP. Si sync multi-appareils nécessaire plus tard : ajouter
  une API Spring Boot derrière la couche persistance, sans toucher aux composants UI
  (la persistance est isolée derrière des hooks, pas appelée en dur depuis l'UI).
- Les streaks ne sont **jamais stockés** — toujours recalculés depuis les `HabitLog`
  via date-fns. Une valeur dérivée stockée en base = désynchro garantie tôt ou tard.
- Les `EarnedBadge` sont **append-only** : jamais retirés une fois acquis, même si le
  streak qui les a déclenchés casse ensuite.
- Fréquence d'habitude : `DAILY` ou `SPECIFIC_DAYS` (jours de la semaine) uniquement.
  Le mode "X fois/semaine, n'importe quel jour" est hors scope pour le MVP (l'unité du
  streak change : semaines au lieu de jours).

## Modèle de données (Dexie)
```ts
Habit       { id, name, icon, color, frequency, tracking, createdAt, archived, activeTimerStartedAt? }
HabitLog    { id, habitId, date, createdAt, value?, note? } // une ligne = un jour
            // date = jour (yyyy-MM-dd, unité des streaks) ; createdAt = dernier changement (fil d'activité)
EarnedBadge { id, habitId?, badgeType, earnedAt }
```

`tracking` (`Habit`) : `{ type: 'BOOLEAN' }` ou `{ type: 'QUANTITY', unit, target, inputMode }`.
- `QUANTITY` compare `HabitLog.value` à `target` pour savoir si le jour compte pour le
  streak (pas juste la présence d'un log).
- Une seule ligne `HabitLog` par jour même en `QUANTITY` : une nouvelle saisie
  **s'ajoute** à `value` existant (cumul intra-journée), jamais une ligne par saisie.
- `inputMode: 'timer'` fige `unit` à des minutes ; `activeTimerStartedAt` (sur
  `Habit`) porte l'instant de départ — l'écoulé se calcule à l'arrêt, pas de minuteur
  qui tourne réellement en arrière-plan (survit à la fermeture de l'onglet/PWA).

## Règles de streak / badges
Détail complet (algorithmes, seuils, règles d'évaluation) dans
`docs/streak-badges-spec.md` — ne pas dupliquer ici, s'y référer.

## Conventions
- TypeScript strict.
- Logique métier (streaks, badges) dans des fonctions pures, testées, séparées des
  composants React — jamais de calcul de streak dans un composant.
- Pas de valeur dérivée stockée en cache sans une raison de perf mesurée.
