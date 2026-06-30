import { useState, lazy, Suspense } from 'react';
import type { Habit } from './db/types.ts';
import {
  createHabit,
  updateHabit,
  archiveHabit,
  type HabitDraft,
} from './hooks/useHabits.ts';
import { HomeScreen } from './components/checkin/HomeScreen.tsx';
import { HabitForm } from './components/habits/HabitForm.tsx';
import { HabitDetail } from './components/detail/HabitDetail.tsx';
import { BadgesScreen } from './components/badges/BadgesScreen.tsx';
import { ActivityScreen } from './components/activity/ActivityScreen.tsx';
import { BottomNav, type TabbedScreen } from './components/layout/BottomNav.tsx';

// Stats charge Recharts (lourd) → chargé à la demande, hors du bundle initial.
const StatsScreen = lazy(() =>
  import('./components/stats/StatsScreen.tsx').then((m) => ({ default: m.StatsScreen })),
);

type Screen = TabbedScreen | 'detail' | 'form';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [editing, setEditing] = useState<Habit | null>(null);
  const [detail, setDetail] = useState<Habit | null>(null);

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

  function backHome() {
    setEditing(null);
    setScreen('home');
  }

  async function handleSubmit(draft: HabitDraft) {
    if (editing) await updateHabit(editing.id, draft);
    else await createHabit(draft);
    backHome();
  }

  async function handleArchive() {
    if (editing) await archiveHabit(editing.id);
    backHome();
  }

  const showTabbed = screen !== 'form' && screen !== 'detail';

  return (
    <div className="flex min-h-full w-full items-center justify-center bg-[radial-gradient(120%_80%_at_50%_-10%,#15171F_0%,#0B0D11_60%)] p-5">
      <div className="relative flex h-[min(880px,94vh)] w-[420px] max-w-full flex-col overflow-hidden rounded-[34px] border border-line-soft bg-frame shadow-[0_30px_80px_rgba(0,0,0,.55)]">
        <div className="scrollarea flex-1 overflow-y-auto overflow-x-hidden">
          {screen === 'home' && <HomeScreen onOpenHabit={openDetail} />}

          {screen === 'detail' && detail && (
            <HabitDetail
              habit={detail}
              onBack={() => setScreen('home')}
              onEdit={openEdit}
            />
          )}

          {screen === 'form' && (
            <HabitForm
              {...(editing ? { habit: editing, onArchive: handleArchive } : {})}
              onSubmit={handleSubmit}
              onCancel={() => setScreen(editing ? 'detail' : 'home')}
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
        </div>

        {showTabbed && (
          <BottomNav
            current={screen}
            onNavigate={(s) => setScreen(s)}
            onCreate={openCreate}
          />
        )}
      </div>
    </div>
  );
}
