# Design system — thème sombre « Suivi d'habitudes »

> **Évolution Hability (26 décembre 2026) :** ce README documente le système
> technique actuellement consommé par l'application. La nouvelle identité et les
> règles proposées sont consolidées dans [HABILITY-Design-System.md](HABILITY-Design-System.md),
> avec le [dossier de recherche](HABILITY-Recherche-UX.md) et les
> [jetons candidats](hability-v0.1.tokens.css). Ces derniers ne sont pas encore
> importés ; les règles techniques existantes restent applicables jusqu'à la migration.
> La [spécification des composants élémentaires](HABILITY-Composants-Elementaires.md)
> et sa [galerie interactive](hability-elements.html) constituent l'étape suivante.

Extrait d'une application réelle. Chaque règle ci-dessous corrige un défaut qui
avait été livré : rien n'est théorique, tout a été mesuré sur écran.

```
design-system/
  tokens.css    couleurs, typographie, rayons, mouvement
  base.css      règles de base (focus, mouvement réduit, zoom iOS)
  README.md     ce fichier — les règles et les recettes
```

## Installation

**Tailwind v4** (configuration CSS-first, pas de `tailwind.config.js`) :

```css
@import "tailwindcss";
@import "./design-system/tokens.css";
@import "./design-system/base.css";
```

Les utilitaires `bg-surface`, `text-muted`, `rounded-card`, `animate-fadeup`…
sont générés automatiquement.

**Sans Tailwind** : remplacer `@theme {` par `:root {` dans `tokens.css`. Les
variables s'utilisent alors en `var(--color-accent)`.

**Polices** : DM Sans, Space Grotesk, JetBrains Mono. À **auto-héberger**, pas à
charger depuis un CDN — voir la règle 6.

---

## Les six règles

### 1. Agrandir la zone tappable, pas le dessin

Un glyphe de 14 px dans une boîte de 40 px. Jamais une icône de 40 px.

| Rôle | Zone | Référence |
|---|---|---|
| Minimum absolu | **24 × 24** | WCAG 2.2 AA, critère 2.5.8 |
| Action secondaire | **40 × 40** | |
| Action principale, gestes répétés | **44 × 44** | Apple HIG, WCAG 2.5.5 (AAA) |

Le critère 2.5.8 prévoit une exception d'espacement : une cible plus petite reste
conforme si un cercle de 24 px centré dessus ne recoupe aucune autre cible. Elle
ne sauve donc **pas** un bouton collé à un autre — cas le plus fréquent.

Quand la zone agrandie mange la largeur du contenu, la récupérer par une marge
négative **vers l'extérieur** (`-mr-1.5` contre le bord du conteneur) : la zone
déborde dans le remplissage, où il n'y a rien à toucher par erreur.

### 2. 16 px minimum dans les champs de saisie sur tactile

Sous 16 px, Safari iOS agrandit la page à la mise au point et la laisse décalée.
Traité par `base.css` pour toute l'app en une règle. Invisible en développement
sur ordinateur — donc à ne jamais retirer « parce que ça ne sert à rien ».

### 3. Tout gris se vérifie avant d'exister

Le gris de texte secondaire de la maquette d'origine donnait 3,34:1 — sous le
seuil AA — alors qu'il portait tout le texte en 11-13 px. Corrigé à 4,55:1 en
gardant la teinte.

Trois niveaux suffisent (`ink` / `muted` / `faint`). Un quatrième gris se
justifie par un contraste mesuré, pas par une intention.

### 4. Une seule zone qui défile

L'enveloppe fait exactement la hauteur de l'écran et ne défile jamais ; le
défilement vit dans le conteneur de contenu.

```html
<div class="h-dvh w-full overflow-hidden">     <!-- enveloppe -->
  <div class="flex h-full flex-col">           <!-- châssis -->
    <aside>…</aside>                           <!-- rail éventuel -->
    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <main class="flex-1 overflow-y-auto">…</main>
      <nav class="shrink-0">…</nav>
    </div>
  </div>
</div>
```

**Le piège qui coûte une journée** : `min-h-0` sur la colonne intermédiaire. La
taille minimale automatique d'un élément flex vaut la hauteur de son **contenu** ;
sans `min-h-0`, la colonne déborde du châssis, qui la rogne. Constaté : barre de
navigation projetée 365 px sous l'écran et zone de contenu qui refusait de
défiler. `<main>` y échappe grâce à son `overflow-y-auto` — pas la colonne qui le
porte.

`h-dvh` et non `100vh` : suit la barre d'URL rétractable des navigateurs mobiles.

Et jamais de hauteur en `vh` sur un élément qui a du remplissage autour :
`94vh` ignore le remplissage, l'ensemble dépasse le viewport, la page se met à
défiler derrière la zone défilante. Utiliser `h-full` dans une enveloppe `h-dvh`.

### 5. Bord à bord ⇒ marges de sécurité

Dès que le contenu touche les bords, les encoches comptent. `viewport-fit=cover`
dans le `<meta name="viewport">`, puis :

```css
padding-top: env(safe-area-inset-top);
padding-left: env(safe-area-inset-left);
padding-right: env(safe-area-inset-right);
```

Les insets **horizontaux** valent 0 en portrait mais ~44 px en paysage sur un
téléphone à encoche — largeur à laquelle on est déjà au-delà du point de rupture
`sm`, donc sans gouttière pour absorber la découpe. Le bas se traite dans la
barre de navigation : `padding-bottom: max(1.25rem, env(safe-area-inset-bottom))`.

### 6. Auto-héberger les polices

Une feuille de styles vers un CDN de polices, c'est : une requête tierce
bloquante au rendu, aucune typographie hors ligne à la première visite (fatal
pour une PWA), et l'adresse IP de chaque visiteur transmise à un tiers — ce qui
contredit frontalement une app qui promet de ne rien envoyer nulle part.

Six fichiers woff2 (plages `latin` et `latin-ext`), 121 Ko au total. Penser à
ajouter `woff2` aux motifs de préchargement du service worker : sinon la PWA
s'ouvre sans typographie hors ligne, et on a déplacé le problème.

---

## Recettes

Classes Tailwind ; sans Tailwind, les équivalents `var(--…)` sont directs.

**Carte** — le conteneur de tout contenu groupé
```html
<div class="rounded-card border border-line bg-surface px-4 py-4">
```

**Pastille** — une valeur courte et lisible d'un coup d'œil
```html
<span class="inline-flex shrink-0 items-center gap-1 whitespace-nowrap
             rounded-full bg-accent/15 py-1 pl-1.5 pr-2.5 text-accent">
  <Icône /> <span class="font-mono text-xs font-medium">12 j</span>
</span>
```
`shrink-0` et `whitespace-nowrap` ne sont pas décoratifs : sans eux, la pastille
se comprime et son texte passe à la ligne dès que la place manque.

**Bascule ronde** — le geste principal, répété tous les jours
```html
<button class="flex h-11 w-11 shrink-0 items-center justify-center">
  <span class="flex h-8 w-8 items-center justify-center rounded-full
               bg-accent text-frame [animation:pop_.28s_ease]">✓</span>
</button>
```
Dessin 32, zone 44. L'animation `pop` ne joue qu'à la validation.

**Contrôle segmenté**
```html
<div class="inline-flex rounded-full border border-line bg-surface p-1">
  <button class="rounded-full px-4 py-2 text-xs font-medium
                 bg-ink text-frame">Actif</button>
  <button class="rounded-full px-4 py-2 text-xs font-medium
                 text-muted">Inactif</button>
</div>
```
`py-2` et non `py-1` : c'est ce qui fait passer la hauteur de 31 à 36 px.

**Feuille remontante / dialogue** — remontante sur téléphone, centrée au-delà
```html
<div class="fixed inset-0 z-50 flex items-end justify-center bg-black/50
            sm:items-center sm:p-8" onclick="fermer()">
  <div role="dialog" aria-modal="true" aria-labelledby="titre"
       class="w-full max-w-[420px] rounded-t-sheet border-t border-line
              bg-frame p-5 pb-8 sm:rounded-sheet sm:border"
       onclick="event.stopPropagation()">
```
Le `role` et l'`aria-modal` ne sont pas facultatifs : sans eux, un lecteur
d'écran annonce une pile de champs sans dire qu'une feuille s'est ouverte.

**Barre de navigation avec action centrale**
```html
<nav class="flex shrink-0 items-center justify-around border-t border-line-soft
            bg-frame px-3.5 pt-2 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
  <!-- 2 onglets -->
  <button aria-label="Créer"
          class="-mt-6 flex h-14 w-14 shrink-0 items-center justify-center
                 rounded-full bg-accent text-frame
                 shadow-[0_8px_20px_rgba(124,139,255,.35)]
                 transition-transform active:scale-90">+</button>
  <!-- 2 onglets -->
</nav>
```
**Quatre onglets maximum** avec le bouton central. À six, le libellé le plus long
touchait le bord de son bouton dès 320 px. Le bouton de création ne doit pas être
un onglet parmi les autres : c'est l'action principale, elle mérite sa forme et
sa couleur — pas le gris le plus pâle de la palette.

**Squelette de chargement**
```html
<div class="animate-pulse rounded-chip bg-surface-2" style="height: 24px"></div>
```
Reprendre les hauteurs EXACTES du contenu réel, et les maintenir quand la
typographie change — sinon la liste saute à l'arrivée des données.

---

## Les garde-fous à emporter

Les règles ci-dessus se perdent en trois commits si rien ne les vérifie. Ce qui a
réellement attrapé des régressions ici :

1. **Géométrie en vrai navigateur** (Playwright). jsdom ne calcule aucune mise en
   page — `getBoundingClientRect` y rend des zéros. Trois assertions suffisent :
   la page ne défile pas, la navigation est dans l'écran, le bas du contenu est
   atteignable.
2. **Taille des cibles**, avec le calcul de l'exception d'espacement — sinon le
   test condamne des boutons conformes et on apprend à l'ignorer.
3. **Références visuelles**, indispensables dès qu'on touche aux jetons : elles
   transforment un balayage de 250 valeurs en une série de diffs à relire.
   À rendre déterministes d'abord (horloge figée, données fixes, attente des
   polices et de la fin des mutations du DOM) : une image instable est pire
   qu'aucune image.
4. **Aucune requête vers un tiers**, si l'app promet de garder les données
   locales.

Et pour chacun : vérifier qu'il **échoue** en réintroduisant le défaut. Un test
de mise en page écrit après coup passe souvent pour de mauvaises raisons — deux
des miens passaient à vide faute d'avoir le bon état à l'écran.
