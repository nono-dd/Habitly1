import { useState, useEffect, lazy, Suspense } from 'react';
import type { Habit, Goal } from './db/types.ts';
import {
  createHabit,
  updateHabit,
  archiveHabit,
  type HabitDraft,
} from './hooks/useHabits.ts';
import { createGoal, updateGoal, setGoalStatus, type GoalDraft } from './hooks/useGoals.ts';
import { HomeScreen } from './components/checkin/HomeScreen.tsx';
import { HabitForm } from './components/habits/HabitForm.tsx';
import { HabitDetail } from './components/detail/HabitDetail.tsx';
import { BadgesScreen } from './components/badges/BadgesScreen.tsx';
import { ActivityScreen } from './components/activity/ActivityScreen.tsx';
import { SettingsScreen } from './components/settings/SettingsScreen.tsx';
import { PrivateGate } from './components/private/PrivateGate.tsx';
import { PrivateScreen } from './components/private/PrivateScreen.tsx';
import { GoalsScreen } from './components/goals/GoalsScreen.tsx';
import { GoalForm } from './components/goals/GoalForm.tsx';
import { BottomNav, type TabbedScreen } from './components/layout/BottomNav.tsx';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen.tsx';
import { useProfile } from './hooks/useProfile.ts';
import { useBackButton } from './hooks/useBackButton.ts';
import { useReminders } from './hooks/useReminders.ts';
import { useTimerAutoStop } from './hooks/useTimerAutoStop.ts';

// Stats et le détail d'objectif chargent Recharts (lourd) → chargés à la
// demande, hors du bundle initial.
const StatsScreen = lazy(() =>
  import('./components/stats/StatsScreen.tsx').then((m) => ({ default: m.StatsScreen })),
);
const GoalDetailScreen = lazy(() =>
  import('./components/goals/GoalDetailScreen.tsx').then((m) => ({ default: m.GoalDetailScreen })),
);

type Screen = TabbedScreen | 'detail' | 'form' | 'settings' | 'private' | 'goalDetail' | 'goalForm';

/** Raccourci PWA (cf. `shortcuts` du manifeste) : `/?action=new` démarre
 *  directement sur le formulaire de création d'habitude. */
function initialScreen(): Screen {
  return new URLSearchParams(window.location.search).get('action') === 'new' ? 'form' : 'home';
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

  useBackButton(screen, screen === 'home', goBack);
  // Actifs sur tous les écrans : rappels d'habitudes et arrêt auto des chronos.
  useReminders();
  useTimerAutoStop();

  function openDetail(habit: Habit) {
    setDetail(habit);
    setScreen('detail');
  }

  function openCreate() {
    setEditing(null);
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
      await updateHabit(editing.id, draft);
      setDetail({ ...editing, ...draft });
      setEditing(null);
      setScreen('detail');
    } else {
      await createHabit(draft);
      setScreen('home');
    }
  }

  async function handleArchive() {
    if (editing) await archiveHabit(editing.id);
    setEditing(null);
    setDetail(null);
    setScreen('home');
  }

  function handleImported() {
    // Toutes les données ont été remplacées : les ids déjà ouverts ne sont plus fiables.
    setEditing(null);
    setDetail(null);
    setScreen('home');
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

  async function handleGoalSubmit(draft: GoalDraft) {
    if (editingGoal) {
      // Même logique que handleSubmit (habitudes) : retour à la fiche avec les
      // champs modifiés reflétés immédiatement, pas d'attente du re-fetch.
      await updateGoal(editingGoal.id, draft);
      setGoalDetail({ ...editingGoal, ...draft });
      setEditingGoal(null);
      setScreen('goalDetail');
    } else {
      await createGoal(draft);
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
      <div className="flex min-h-full w-full items-center justify-center bg-[radial-gradient(120%_80%_at_50%_-10%,#15171F_0%,#0B0D11_60%)] p-5">
        <div className="relative flex h-[min(880px,94vh)] w-[420px] max-w-full flex-col overflow-hidden rounded-[34px] border border-line-soft bg-frame shadow-[0_30px_80px_rgba(0,0,0,.55)]">
          <div className="scrollarea flex-1 animate-fadeup overflow-y-auto overflow-x-hidden">
            <OnboardingScreen onDone={saveProfile} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-full w-full items-center justify-center bg-[radial-gradient(120%_80%_at_50%_-10%,#15171F_0%,#0B0D11_60%)] p-5">
      <div className="relative flex h-[min(880px,94vh)] w-[420px] max-w-full flex-col overflow-hidden rounded-[34px] border border-line-soft bg-frame shadow-[0_30px_80px_rgba(0,0,0,.55)]">
        {/* `key={screen}` : remonte la zone défilante à chaque changement d'écran —
            le scroll repart en haut et l'entrée en fondu (fadeup) est rejouée. */}
        <div key={screen} className="scrollarea flex-1 animate-fadeup overflow-y-auto overflow-x-hidden">
          {screen === 'home' && (
            <HomeScreen onOpenHabit={openDetail} onOpenSettings={() => setScreen('settings')} />
          )}

          {screen === 'detail' && detail && (
            <HabitDetail
              habit={detail}
              onBack={goBack}
              onEdit={openEdit}
            />
          )}

          {screen === 'form' && (
            <HabitForm
              {...(editing ? { habit: editing, onArchive: handleArchive } : {})}
              onSubmit={handleSubmit}
              onCancel={goBack}
            />
          )}

          {screen === 'stats' && (
            <Suspense
              fallback={<p className="py-16 text-center text-sm text-faint">Chargement…</p>}
            >
              <StatsScreen />
            </Suspense>
          )}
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

          {screen === 'goals' && <GoalsScreen onOpenGoal={openGoalDetail} onCreate={openGoalCreate} />}

          {screen === 'goalDetail' && goalDetail && (
            <Suspense fallback={<p className="py-16 text-center text-sm text-faint">Chargement…</p>}>
              <GoalDetailScreen goal={goalDetail} onBack={goBack} onEdit={openGoalEdit} />
            </Suspense>
          )}

          {screen === 'goalForm' && (
            <GoalForm
              {...(editingGoal ? { goal: editingGoal, onAbandon: handleAbandonGoal } : {})}
              onSubmit={handleGoalSubmit}
              onCancel={goBack}
            />
          )}
        </div>

        {showTabbed && (
          <BottomNav
            current={screen}
            onNavigate={(s) => setScreen(s)}
            onCreate={screen === 'goals' ? openGoalCreate : openCreate}
          />
        )}
      </div>
    </div>
  );
}
