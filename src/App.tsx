import { useState, useEffect, lazy, Suspense } from 'react';
import { format, isSameDay } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, Goal } from './db/types.ts';
import type { Profile } from './lib/profile.ts';
import type { HabitTemplate } from './constants/habitTemplates.ts';
import {
  createHabit,
  updateHabit,
  archiveHabit,
  deleteHabit,
  type HabitDraft,
} from './hooks/useHabits.ts';
import { nextDueDate } from './lib/frequency.ts';
import { createGoal, updateGoal, setGoalStatus, type GoalDraft } from './hooks/useGoals.ts';
import { HomeScreen } from './components/checkin/HomeScreen.tsx';
import { HabitDetail } from './components/detail/HabitDetail.tsx';
import { BadgesScreen } from './components/badges/BadgesScreen.tsx';
import { ActivityScreen } from './components/activity/ActivityScreen.tsx';
import { GoalsScreen } from './components/goals/GoalsScreen.tsx';
import { BottomNav } from './components/layout/BottomNav.tsx';
import { SideNav } from './components/layout/SideNav.tsx';
import type { TabbedScreen } from './components/layout/tabs.ts';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen.tsx';
import { useProfile } from './hooks/useProfile.ts';
import { useBackButton } from './hooks/useBackButton.ts';
import { useReminders } from './hooks/useReminders.ts';
import { useTimerAutoStop } from './hooks/useTimerAutoStop.ts';
import { useWriteErrors } from './hooks/useWriteErrors.ts';
import { Icon } from './components/ui/Icon.tsx';
import { IconButton } from './components/ui/kit.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';

/* ── Écrans chargés à la demande ──
 * Le bundle initial ne doit porter que le chemin courant : ouvrir l'app, voir
 * ses habitudes, cocher. Tout le reste arrive au premier usage.
 * - Stats et détail d'objectif tirent Recharts (lourd) ;
 * - la section privée embarque la crypto du coffre (PBKDF2, chiffrement) alors
 *   que la plupart des sessions ne l'ouvrent jamais ;
 * - formulaires et réglages ne servent qu'à la création/édition, pas au
 *   check-in quotidien. */
const StatsScreen = lazy(() =>
  import('./components/stats/StatsScreen.tsx').then((m) => ({ default: m.StatsScreen })),
);
const GoalDetailScreen = lazy(() =>
  import('./components/goals/GoalDetailScreen.tsx').then((m) => ({ default: m.GoalDetailScreen })),
);
const HabitForm = lazy(() =>
  import('./components/habits/HabitForm.tsx').then((m) => ({ default: m.HabitForm })),
);
const GoalForm = lazy(() =>
  import('./components/goals/GoalForm.tsx').then((m) => ({ default: m.GoalForm })),
);
const SettingsScreen = lazy(() =>
  import('./components/settings/SettingsScreen.tsx').then((m) => ({ default: m.SettingsScreen })),
);
const PrivateGate = lazy(() =>
  import('./components/private/PrivateGate.tsx').then((m) => ({ default: m.PrivateGate })),
);
const PrivateScreen = lazy(() =>
  import('./components/private/PrivateScreen.tsx').then((m) => ({ default: m.PrivateScreen })),
);

type Screen =
  | TabbedScreen
  | 'detail'
  | 'form'
  | 'settings'
  | 'private'
  | 'goalDetail'
  | 'goalForm';

/**
 * Cadre de l'application, commun à l'onboarding et à l'app.
 *
 * Bord à bord sur TOUTES les tailles d'écran : c'est l'app, pas la maquette d'un
 * téléphone posée sur un fond. Plus de cadre flottant, donc ni rayon, ni bordure,
 * ni ombre — à ras des bords, ils ne dessineraient qu'une découpe arbitraire.
 *
 * Les `env(safe-area-inset-*)` (actifs grâce à `viewport-fit=cover`, cf.
 * index.html) contournent l'encoche. Les insets HORIZONTAUX comptent désormais :
 * ils valent 0 en portrait mais ~44 px en paysage sur un téléphone à encoche —
 * largeur à laquelle on est déjà au-delà de `sm`, donc sans gouttière pour
 * absorber la découpe. Le bas est traité par la barre de navigation elle-même
 * (cf. BottomNav). Sur un écran sans découpe, tout vaut 0 : aucun effet.
 *
 * `h-full`/`w-full` et NON des dimensions en `vh`/`vw` : l'enveloppe (`h-dvh`)
 * porte déjà la taille de l'écran. Une hauteur en `vh` ignorait le padding de
 * l'enveloppe — cadre + padding dépassaient le viewport, qui se mettait à défiler
 * derrière la zone défilante interne (mesuré : 6 px de trop en 1280×720).
 *
 * La largeur du CONTENU n'est pas portée par le cadre : chaque écran pose
 * `pageWidth` (cf. ui/kit) sur son en-tête et sur son contenu. Le filet de
 * l'en-tête va ainsi d'un bord à l'autre, le contenu s'arrête à 1600 px.
 */
const FRAME_BASE =
  'relative flex h-full w-full flex-col overflow-hidden bg-frame ' +
  'pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]';

/** Raccourci PWA (cf. `shortcuts` du manifeste) : `/?action=new` démarre
 *  directement sur la création d'habitude, comme le bouton « Nouvelle habitude ». */
function initialScreen(): Screen {
  return new URLSearchParams(window.location.search).get('action') === 'new'
    ? 'form'
    : 'home';
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  // Premier lancement : tant que le profil n'est pas complété, seul l'écran de
  // bienvenue est rendu (cf. gate en bas de ce composant).
  const [profile, saveProfile] = useProfile();

  // Nettoie `?action=…` une fois consommé : un rechargement ne doit pas rouvrir
  // le formulaire, et l'URL reste propre pour le partage/l'historique.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  const [editing, setEditing] = useState<Habit | null>(null);
  /** Modèle touché sur l'accueil, point de départ du formulaire de création. */
  const [template, setTemplate] = useState<HabitTemplate | null>(null);
  /** Confirmation d'une création, sur l'accueil : l'habitude peut s'y trouver
   *  sous la ligne de flottaison, ou être absente si elle n'est pas prévue ce jour-là. */
  const [created, setCreated] = useState<string | null>(null);
  const [detail, setDetail] = useState<Habit | null>(null);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [goalDetail, setGoalDetail] = useState<Goal | null>(null);

  /** Remonte d'un niveau. Sert au bouton retour du navigateur/Android ET aux
   *  boutons « retour »/« annuler » de l'UI — une seule carte des parents. */
  function goBack() {
    switch (screen) {
      case 'form':
        setScreen(editing ? 'detail' : 'home');
        setEditing(null);
        break;
      case 'goalForm':
        setScreen(editingGoal ? 'goalDetail' : 'goals');
        setEditingGoal(null);
        break;
      case 'private':
        setScreen('settings');
        break;
      case 'goalDetail':
        setScreen('goals');
        break;
      case 'home':
        break; // à la racine : le navigateur reprend la main (quitter l'app)
      default:
        setScreen('home'); // detail, settings et les onglets remontent à l'accueil
    }
  }

  // Filet des écritures « feu et oubli » (cf. useWriteErrors) : monté ici pour
  // couvrir tous les écrans.
  const writeErrors = useWriteErrors();

  // La confirmation ne vaut que pour ce passage sur l'accueil.
  useEffect(() => {
    if (screen !== 'home') setCreated(null);
  }, [screen]);

  useBackButton(screen, screen === 'home', goBack);
  // Actifs sur tous les écrans : rappels d'habitudes et arrêt auto des chronos.
  useReminders();
  useTimerAutoStop();

  function openDetail(habit: Habit) {
    setDetail(habit);
    setScreen('detail');
  }

  function openCreate(suggested?: HabitTemplate) {
    setEditing(null);
    setTemplate(suggested ?? null);
    setScreen('form');
  }

  function openEdit(habit: Habit) {
    setEditing(habit);
    setScreen('form');
  }

  async function handleSubmit(draft: HabitDraft) {
    if (editing) {
      // Édition ouverte depuis Détail (seul point d'entrée actuel) : on y revient,
      // avec les champs modifiés reflétés immédiatement (pas d'attente du re-fetch).
      const updated = await updateHabit(editing.id, draft);
      setDetail(updated ?? { ...editing, ...draft });
      setEditing(null);
      setScreen('detail');
    } else {
      await createHabit(draft);
      const today = new Date();
      const next = nextDueDate(draft.frequency, today);
      const later = next && !isSameDay(next, today);
      setCreated(
        `« ${draft.name} » est ajoutée.` +
          (later ? ` Premier jour : ${format(next, 'EEEE', { locale: fr })}.` : ''),
      );
      setScreen('home');
    }
  }

  async function handleArchive() {
    if (editing) await archiveHabit(editing.id);
    setEditing(null);
    setDetail(null);
    setScreen('home');
  }

  /** Suppression définitive : check-ins et badges sont conservés (cf. deleteHabit). */
  async function handleDelete() {
    if (editing) await deleteHabit(editing.id);
    setEditing(null);
    setDetail(null);
    setScreen('home');
  }

  function handleImported(importedProfile: Profile | null) {
    // Toutes les données ont été remplacées : les ids déjà ouverts ne sont plus fiables.
    setEditing(null);
    setDetail(null);
    setScreen('home');
    // Le profil, lui, ne se rafraîchit pas tout seul avec l'écran : `SettingsScreen`
    // a sa PROPRE instance de `useProfile()`, sur le point d'être démontée (l'écran
    // repasse à `home` juste au-dessus) — écrire depuis là-bas ne mettrait à jour
    // qu'un état qui va disparaître. Seule CETTE instance-ci, dont dépendent le rail
    // latéral (`firstName`) et la garde d'onboarding, doit être réécrite ici.
    if (importedProfile) saveProfile(importedProfile);
  }

  function openGoalDetail(goal: Goal) {
    setGoalDetail(goal);
    setScreen('goalDetail');
  }

  function openGoalCreate() {
    setEditingGoal(null);
    setScreen('goalForm');
  }

  function openGoalEdit(goal: Goal) {
    setEditingGoal(goal);
    setScreen('goalForm');
  }

  async function handleGoalSubmit(draft: GoalDraft, steps: string[]) {
    if (editingGoal) {
      // Même logique que handleSubmit (habitudes) : retour à la fiche avec les
      // champs modifiés reflétés immédiatement, pas d'attente du re-fetch.
      await updateGoal(editingGoal.id, draft);
      setGoalDetail({ ...editingGoal, ...draft });
      setEditingGoal(null);
      setScreen('goalDetail');
    } else {
      await createGoal(draft, steps);
      setScreen('goals');
    }
  }

  async function handleAbandonGoal() {
    if (editingGoal) await setGoalStatus(editingGoal.id, 'abandoned');
    setEditingGoal(null);
    setGoalDetail(null);
    setScreen('goals');
  }

  const showTabbed =
    screen === 'home' || screen === 'stats' || screen === 'goals' || screen === 'badges' || screen === 'activity';

  if (!profile) {
    return (
      <div className="h-dvh w-full overflow-hidden">
        <div className={FRAME_BASE}>
          <main className="scrollarea flex-1 animate-fadeup overflow-y-auto overflow-x-hidden">
            <OnboardingScreen onDone={saveProfile} />
          </main>
        </div>
      </div>
    );
  }

  /* Enveloppe : `h-dvh` + `overflow-hidden` — elle fait exactement la hauteur de
     l'écran (`dvh` suit la barre d'URL rétractable des navigateurs mobiles) et ne
     défile jamais. Tout le défilement a lieu dans `<main>`, une seule zone, sur
     toutes les tailles d'écran. */
  return (
    <div className="h-dvh w-full overflow-hidden">
      {/* Téléphone : une colonne, navigation en bas (zone du pouce).
          ≥ md : la navigation passe à gauche, d'où le passage en ligne. */}
      <div className={`${FRAME_BASE} md:flex-row`}>
        <SideNav
          current={showTabbed ? (screen as TabbedScreen) : null}
          onNavigate={(s) => setScreen(s)}
          onCreate={() => (screen === 'goals' ? openGoalCreate() : openCreate())}
          onOpenSettings={() => setScreen('settings')}
          settingsActive={screen === 'settings'}
          firstName={profile.firstName}
        />

        {/* `min-h-0` (et `min-w-0` pour la colonne large) : sans lui, la taille
            minimale automatique d'un élément flex vaut la hauteur de son CONTENU.
            La colonne débordait alors du cadre, qui la rognait (`overflow-hidden`)
            — sur téléphone la barre de navigation partait sous l'écran et `<main>`
            ne défilait plus du tout, faute d'être borné. `<main>` échappe à la
            règle grâce à son `overflow-y-auto`, pas cette colonne intermédiaire. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* `key={screen}` : remonte la zone défilante à chaque changement d'écran —
              le scroll repart en haut et l'entrée en fondu (fadeup) est rejouée. */}
          {/* `<main>` : point de saut du lecteur d'écran, qui n'a sinon aucun moyen
              d'atteindre le contenu sans retraverser la navigation à chaque écran. */}
          <main
            key={screen}
            className="pagescroll flex-1 animate-fadeup overflow-y-auto overflow-x-hidden"
          >
              {/* Frontière d'erreur PAR ÉCRAN, hors de la navigation : un écran qui
                  casse n'emporte plus l'app entière. `key={screen}` la réarme au
                  changement d'onglet — sinon l'erreur survivrait à la navigation.
                  Une seule frontière de suspense pour tous les écrans différés. */}
              <ErrorBoundary key={screen} variant="ecran">
                <Suspense
                  fallback={<p className="py-16 text-center text-sm text-faint">Chargement…</p>}
                >
              {screen === 'home' && (
                <HomeScreen
                  onOpenHabit={openDetail}
                  onOpenSettings={() => setScreen('settings')}
                  onCreate={openCreate}
                />
              )}

              {screen === 'detail' && detail && (
                <HabitDetail habit={detail} onBack={goBack} onEdit={openEdit} />
              )}

              {screen === 'form' && (
                <HabitForm
                  {...(editing
                    ? { habit: editing, onArchive: handleArchive, onDelete: handleDelete }
                    : template
                      ? { template }
                      : {})}
                  onSubmit={handleSubmit}
                  onCancel={goBack}
                />
              )}

              {screen === 'stats' && <StatsScreen onOpenActivity={() => setScreen('activity')} />}
              {screen === 'badges' && <BadgesScreen />}
              {screen === 'activity' && <ActivityScreen />}

              {screen === 'settings' && (
                <SettingsScreen
                  onBack={goBack}
                  onImported={handleImported}
                  onOpenPrivate={() => setScreen('private')}
                />
              )}

              {screen === 'private' && (
                <PrivateGate onBack={goBack}>
                  <PrivateScreen onBack={goBack} />
                </PrivateGate>
              )}

              {screen === 'goals' && (
                <GoalsScreen onOpenGoal={openGoalDetail} onCreate={openGoalCreate} />
              )}

              {screen === 'goalDetail' && goalDetail && (
                <GoalDetailScreen goal={goalDetail} onBack={goBack} onEdit={openGoalEdit} />
              )}

              {screen === 'goalForm' && (
                <GoalForm
                  {...(editingGoal ? { goal: editingGoal, onAbandon: handleAbandonGoal } : {})}
                  onSubmit={handleGoalSubmit}
                  onCancel={goBack}
                />
              )}
                </Suspense>
              </ErrorBoundary>
          </main>

          {created && screen === 'home' && (
            <div
              role="status"
              className="flex shrink-0 items-center gap-3 border-t border-line bg-surface py-1.5 pl-4 pr-1.5"
            >
              <Icon name="check" size={16} stroke={2.4} className="shrink-0 text-ink" />
              <span className="min-w-0 flex-1 text-sm leading-snug text-ink">{created}</span>
              <button
                onClick={() => openCreate()}
                aria-label="En créer une autre"
                className="min-h-11 shrink-0 px-2 text-sm font-semibold text-ink underline underline-offset-4"
              >
                Une autre
              </button>
              <IconButton icon="x" label="Masquer la confirmation" onClick={() => setCreated(null)} />
            </div>
          )}

          {writeErrors.message && (
            <div
              role="alert"
              className="flex shrink-0 items-center gap-3 border-t border-line bg-surface py-1.5 pl-4 pr-1.5"
            >
              <Icon name="x" size={16} stroke={1.9} className="shrink-0 text-danger" />
              <span className="min-w-0 flex-1 text-sm leading-snug text-ink">{writeErrors.message}</span>
              <IconButton icon="x" label="Masquer l’alerte" onClick={writeErrors.dismiss} />
            </div>
          )}

          {showTabbed && (
            <BottomNav
              current={screen}
              onNavigate={(s) => setScreen(s)}
              onCreate={() => (screen === 'goals' ? openGoalCreate() : openCreate())}
            />
          )}
        </div>
      </div>
    </div>
  );
}
