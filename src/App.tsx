import {Today,Panel,TaskEditor} from './components/Today.tsx';
import {
  Activity,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { differenceInCalendarDays, format, isSameDay } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Habit, HabitLog, Goal } from './db/types.ts';
import type { Profile } from './lib/profile.ts';
import type { HabitTemplate } from './constants/habitTemplates.ts';
import {
  createHabit,
  updateHabit,
  archiveHabit,
  unarchiveHabit,
  deleteHabit,
  type HabitDraft,
} from './hooks/useHabits.ts';
import { useDailySnapshot } from './hooks/useSnapshots.ts';
import { useToday } from './hooks/useToday.ts';
import { dayKey, nextDueDate } from './lib/frequency.ts';
import { changeGoalStatus } from './hooks/goalStatus.ts';
import { createGoal, updateGoal, type GoalDraft } from './hooks/useGoals.ts';
import { BottomNav } from './components/layout/BottomNav.tsx';
import { SideNav } from './components/layout/SideNav.tsx';
import { prepareWhenIdle, preparedScreen } from './components/preparedScreen.ts';
import { TABS, type TabbedScreen } from './components/layout/tabs.ts';
import { OnboardingScreen } from './components/onboarding/OnboardingScreen.tsx';
import { useProfile } from './hooks/useProfile.ts';
import { useBackButton } from './hooks/useBackButton.ts';
import { useReminders } from './hooks/useReminders.ts';
import { useShortcuts } from './hooks/useShortcuts.ts';
import { useShortcutsEnabled } from './hooks/useStoredFlag.ts';
import { useTimerAutoStop } from './hooks/useTimerAutoStop.ts';
import { useWriteErrors } from './hooks/useWriteErrors.ts';
import { confirmSaved, dismissLastingNotice, showNotice } from './hooks/useNotice.ts';
import { leave } from './hooks/useUnsavedGuard.ts';
import { Icon } from './components/ui/Icon.tsx';
import { IconButton } from './components/ui/kit.tsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary.tsx';
import { LeaveDialog } from './components/ui/LeaveDialog.tsx';
import { NoticeBar } from './components/ui/NoticeBar.tsx';
import { Waiting } from './components/ui/Waiting.tsx';

/* ── Écrans chargés à la demande ──
 * Le bundle initial ne doit porter que le chemin courant : ouvrir l'app, voir
 * ses habitudes, cocher. Tout le reste arrive au premier usage.
 * - Stats et détail d'objectif tirent Recharts (lourd) ;
 * - la section privée embarque la crypto du coffre (PBKDF2, chiffrement) alors
 *   que la plupart des sessions ne l'ouvrent jamais ;
 * - formulaires et réglages ne servent qu'à la création/édition, pas au
 *   check-in quotidien.
 *
 * « Au premier usage » ne veut pas dire « attendre » : une fois l'accueil affiché, ils
 * sont préparés un par un quand l'appareil ne fait rien (cf. `prepareWhenIdle`). */
const HomeScreen = preparedScreen(() => import('./components/checkin/HomeScreen.tsx').then((m) => m.HomeScreen));
const HabitDetail = preparedScreen(() => import('./components/detail/HabitDetail.tsx').then((m) => m.HabitDetail));
const BadgesScreen = preparedScreen(() => import('./components/badges/BadgesScreen.tsx').then((m) => m.BadgesScreen));
const ActivityScreen = preparedScreen(() => import('./components/activity/ActivityScreen.tsx').then((m) => m.ActivityScreen));
const GoalsScreen = preparedScreen(() => import('./components/goals/GoalsScreen.tsx').then((m) => m.GoalsScreen));
const StatsScreen = preparedScreen(() => import('./components/stats/StatsScreen.tsx').then((m) => m.StatsScreen));
const GoalDetailScreen = preparedScreen(() => import('./components/goals/GoalDetailScreen.tsx').then((m) => m.GoalDetailScreen));
const YearScreen = preparedScreen(() => import('./components/stats/YearScreen.tsx').then((m) => m.YearScreen));
const HabitForm = preparedScreen(() => import('./components/habits/HabitForm.tsx').then((m) => m.HabitForm));
const GoalForm = preparedScreen(() => import('./components/goals/GoalForm.tsx').then((m) => m.GoalForm));
const SettingsScreen = preparedScreen(() => import('./components/settings/SettingsScreen.tsx').then((m) => m.SettingsScreen));
const PrivateGate = preparedScreen(() => import('./components/private/PrivateGate.tsx').then((m) => m.PrivateGate));
const PrivateScreen = preparedScreen(() => import('./components/private/PrivateScreen.tsx').then((m) => m.PrivateScreen));

/** Du plus au moins attendu : c'est l'ordre de préparation. */
const LATER = [HomeScreen, HabitDetail, GoalsScreen, HabitForm, BadgesScreen, ActivityScreen, GoalForm, GoalDetailScreen, StatsScreen, YearScreen, SettingsScreen, PrivateGate, PrivateScreen];

/** Écrans gardés en mémoire une fois ouverts : on les retrouve comme on les a laissés. */
type KeptScreen = 'home' | 'goals' | 'manage' | 'stats';

type Screen =
  | TabbedScreen
  | 'manage'
  | 'detail'
  | 'form'
  | 'settings'
  | 'private'
  | 'year'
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

/**
 * Écran caché plutôt que démonté : jour choisi, filtre, vue et sections ouvertes sont
 * là au retour, sans rien relire. Caché, il n'écoute plus la base et ne coûte rien.
 */
function Kept({ screen, current, children }: { screen: KeptScreen; current: Screen; children: ReactNode }) {
  const visible = screen === current;
  const [opened, setOpened] = useState(visible);
  if (visible && !opened) setOpened(true);
  if (!opened && !visible) return null;
  return (
    <Activity mode={visible ? 'visible' : 'hidden'}>
      <ErrorBoundary variant="ecran" resetKey={visible}>
        {children}
      </ErrorBoundary>
    </Activity>
  );
}

/** Raccourci PWA (cf. `shortcuts` du manifeste) : `/?action=new` démarre
 *  directement sur la création d'habitude, comme le bouton « Nouvelle habitude ». */
function initialScreen(): Screen {
  return new URLSearchParams(window.location.search).get('action') === 'new'
    ? 'form'
    : 'home';
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  /* Tout changement d'écran passe par `go`. Écrans prêts : il est immédiat. Sinon
     (l'app vient de s'ouvrir), l'écran courant reste affiché jusqu'à l'arrivée du
     suivant, au lieu d'un vide ou d'un « Chargement… ». */
  const [ready, setReady] = useState(false);
  const [going, whenLoaded] = useTransition();
  const go = (update: () => void) => (ready ? update() : whenLoaded(update));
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
  /** Change à chaque ouverture d'un formulaire : « Nouvelle habitude » touché depuis un
   *  formulaire ouvert doit en donner un vierge, pas garder la saisie abandonnée. */
  const [formId, setFormId] = useState(0);
  const [detail, setDetail] = useState<Habit | null>(null);
  const [detailLogs, setDetailLogs] = useState<HabitLog[]>();
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [goalDetail, setGoalDetail] = useState<Goal | null>(null);
  /* Une habitude et l'objectif qu'elle fait avancer s'ouvrent l'un depuis l'autre. Le
     retour ramène d'où l'on vient, un seul cran : faire des allers-retours n'empile rien. */
  const [habitFromGoal, setHabitFromGoal] = useState(false);
  const [goalFromHabit, setGoalFromHabit] = useState(false);
  const [habitOrigin, setHabitOrigin] = useState<'home' | 'manage'>('home');
  const [goalOrigin, setGoalOrigin] = useState<'home' | 'goals'>('goals');
  const [createOrigin, setCreateOrigin] = useState<KeptScreen>('home');
  const [goalCreateOrigin, setGoalCreateOrigin] = useState<KeptScreen>('goals');
  const [privateOrigin, setPrivateOrigin] = useState<'home' | 'settings'>('home');
  const [settingsOrigin, setSettingsOrigin] = useState<'home' | 'manage'>('home');
  const [progressOrigin, setProgressOrigin] = useState<'home' | 'stats'>('stats');
  const [yearOrigin, setYearOrigin] = useState<'manage' | 'stats'>('stats');

  /** Année proposée par l'accueil ; sans elle, le bilan s'ouvre depuis les stats. */
  const [offeredYear, setOfferedYear] = useState<number>();
  const openYear = (year?: number) => go(() => {
    setOfferedYear(year);
    setYearOrigin(screen === 'manage' ? 'manage' : 'stats');
    setScreen('year');
  });

  /** Remonte d'un niveau. Sert au bouton retour du navigateur/Android ET aux
   *  boutons « retour »/« annuler » de l'UI — une seule carte des parents. */
  const goBack = () => go(() => {
    switch (screen) {
      case 'form':
        setScreen(editing ? 'detail' : createOrigin);
        setEditing(null);
        break;
      case 'goalForm':
        setScreen(editingGoal ? 'goalDetail' : goalCreateOrigin);
        setEditingGoal(null);
        break;
      case 'year':
        setScreen(yearOrigin);
        break;
      case 'private':
        setScreen(privateOrigin);
        break;
      case 'settings':
        setScreen(settingsOrigin);
        break;
      case 'badges':
      case 'activity':
        setScreen(progressOrigin);
        break;
      case 'goalDetail':
        setScreen(goalFromHabit ? 'detail' : goalOrigin);
        setGoalFromHabit(false);
        break;
      case 'detail':
        setScreen(habitFromGoal ? 'goalDetail' : habitOrigin);
        setHabitFromGoal(false);
        break;
      case 'home':
        break; // à la racine : le navigateur reprend la main (quitter l'app)
      default:
        setScreen('home'); // settings et les onglets remontent à l'accueil
    }
  });

  /** Nombre d'écrans que `goBack` remonterait avant l'accueil. */
  function depth(): number {
    const habitDepth = habitFromGoal ? (goalOrigin === 'home' ? 2 : 3) : habitOrigin === 'manage' ? 2 : 1;
    const goalDepth = goalFromHabit ? (habitOrigin === 'manage' ? 3 : 2) : goalOrigin === 'home' ? 1 : 2;
    switch (screen) {
      case 'home':
        return 0;
      case 'detail':
        return habitDepth;
      case 'form':
        return editing ? habitDepth + 1 : createOrigin === 'home' ? 1 : 2;
      case 'goalForm':
        return editingGoal ? goalDepth + 1 : goalCreateOrigin === 'home' ? 1 : 2;
      case 'year':
        return 2;
      case 'private':
        return privateOrigin === 'home' ? 1 : settingsOrigin === 'manage' ? 3 : 2;
      case 'settings':
        return settingsOrigin === 'manage' ? 2 : 1;
      case 'badges':
      case 'activity':
        return progressOrigin === 'home' ? 1 : 2;
      case 'goalDetail':
        return goalDepth;
      default:
        return 1;
    }
  }

  // Filet des écritures « feu et oubli » (cf. useWriteErrors) : monté ici pour
  // couvrir tous les écrans.
  const writeErrors = useWriteErrors();

  // Une confirmation de création ne vaut que pour ce passage sur l'accueil.
  useEffect(() => {
    if (screen !== 'home') dismissLastingNotice();
  }, [screen]);

  const show = (next: Screen) => go(() => {
    if (next === 'settings') setSettingsOrigin(screen === 'manage' ? 'manage' : 'home');
    if (next === 'private') setPrivateOrigin(screen === 'settings' ? 'settings' : 'home');
    if (next === 'badges' || next === 'activity') setProgressOrigin(screen === 'stats' ? 'stats' : 'home');
    setScreen(next);
  });

  /** Tout ce qui quitte l'écran passe par `leave` : une saisie en cours demande d'abord. */
  const goBackSafely = () => leave(goBack);
  useBackButton(depth(), goBackSafely);
  // Actifs sur tous les écrans : rappels d'habitudes et arrêt auto des chronos.
  useReminders();
  useTimerAutoStop();
  useDailySnapshot(profile, dayKey(useToday()));

  useEffect(() => prepareWhenIdle(LATER, () => setReady(true)), []);

  /* Une seule zone défilante pour tous les écrans : chacun commence en haut, sauf ceux
     qu'on retrouve, à la hauteur où on les a laissés. */
  const scroller = useRef<HTMLElement>(null);
  const previousScreen = useRef(screen);
  const positions = useRef<Record<KeptScreen, number>>({ home: 0, goals: 0, manage: 0, stats: 0 });
  useLayoutEffect(() => {
    const main = scroller.current;
    const changed = previousScreen.current !== screen;
    previousScreen.current = screen;
    if (!main) return;
    main.scrollTop = screen === 'home' || screen === 'goals' || screen === 'manage' || screen === 'stats' ? positions.current[screen] : 0;
    // Ne pas voler le focus à un champ déjà autofocusé sur le nouvel écran.
    const active = document.activeElement;
    if (changed && !main.closest('[inert]') && (!main.contains(active) || (active instanceof HTMLElement && typeof active.checkVisibility === 'function' && !active.checkVisibility()))) {
      main.focus({ preventScroll: true });
    }
  }, [screen]);
  function rememberPosition(e: React.UIEvent<HTMLElement>) {
    if (screen === 'home' || screen === 'goals' || screen === 'manage' || screen === 'stats') positions.current[screen] = e.currentTarget.scrollTop;
  }

  const [freshStart, setFreshStart] = useState(0);
  /** Retour à l'accueil du jour, en haut et sans filtre. */
  function goHomeAfresh() {
    positions.current.home = 0;
    setFreshStart((n) => n + 1);
    setScreen('home');
  }

  const openDetail = (habit: Habit, logs: HabitLog[]) => go(() => {
    setDetail(habit);
    setDetailLogs(logs);
    setHabitOrigin(screen === 'manage' ? 'manage' : 'home');
    setHabitFromGoal(false);
    setGoalFromHabit(false);
    setScreen('detail');
  });

  const openHabitOfGoal = (habit: Habit, logs: HabitLog[]) => go(() => {
    setDetail(habit);
    setDetailLogs(logs);
    setHabitFromGoal(!goalFromHabit);
    setGoalFromHabit(false);
    setScreen('detail');
  });

  const openGoalOfHabit = (goal: Goal) => go(() => {
    setGoalDetail(goal);
    setGoalFromHabit(!habitFromGoal);
    setHabitFromGoal(false);
    setScreen('goalDetail');
  });

  const openCreate = (suggested?: HabitTemplate) => go(() => {
    setCreateOrigin(screen === 'form' ? createOrigin : screen === 'manage' || screen === 'goals' || screen === 'stats' ? screen : 'home');
    setEditing(null);
    setTemplate(suggested ?? null);
    setFormId((id) => id + 1);
    setScreen('form');
  });

  const openEdit = (habit: Habit) => go(() => {
    setEditing(habit);
    setScreen('form');
  });

  async function handleSubmit(draft: HabitDraft) {
    if (editing) {
      // Édition ouverte depuis Détail (seul point d'entrée actuel) : on y revient,
      // avec les champs modifiés reflétés immédiatement (pas d'attente du re-fetch).
      const updated = await updateHabit(editing.id, draft);
      go(() => {
        setDetail(updated ?? { ...editing, ...draft });
        setEditing(null);
        setScreen('detail');
      });
      confirmSaved('Modifications enregistrées.');
    } else {
      await createHabit(draft);
      const today = new Date();
      const next = nextDueDate(draft.frequency, today);
      const later = next && !isSameDay(next, today);
      // L'habitude peut être sous la ligne de flottaison, ou absente de l'accueil si
      // elle n'est pas prévue ce jour-là : on dit qu'elle existe.
      showNotice({
        message:
          `« ${draft.name} » est ajoutée.` +
          (later ? ` Première fois ${format(next, differenceInCalendarDays(next, today) < 7 ? 'EEEE' : 'EEEE d MMMM', { locale: fr })}.` : ''),
        action: { label: 'Une autre', description: 'En créer une autre', run: () => openCreate() },
      });
      if (createOrigin === 'manage') show('manage'); else go(goHomeAfresh);
    }
  }

  async function handleArchive() {
    if (editing) {
      const { id, name } = editing;
      try { await archiveHabit(id); }
      catch (error) { showNotice({ message: error instanceof Error ? error.message : 'Archivage impossible.' }); return; }
      showNotice({
        message: `« ${name} » est archivée. Son historique est gardé.`,
        action: { label: 'Annuler', run: () => unarchiveHabit(id) },
        seconds: 10,
      });
    }
    go(() => {
      setEditing(null);
      setDetail(null);
      setScreen(habitFromGoal ? 'goalDetail' : habitOrigin);
      setHabitFromGoal(false);
    });
  }

  /** Suppression définitive et détachement des objectifs (P-04). */
  async function handleDelete() {
    if (editing) await deleteHabit(editing.id);
    go(() => {
      setEditing(null);
      setDetail(null);
      setScreen(habitFromGoal ? 'goalDetail' : habitOrigin);
      setHabitFromGoal(false);
    });
  }

  function handleImported(importedProfile: Profile | null, summary: string) {
    // Toutes les données ont été remplacées : les ids déjà ouverts ne sont plus fiables.
    go(() => {
      setEditing(null);
      setDetail(null);
      goHomeAfresh();
    });
    // Le profil, lui, ne se rafraîchit pas tout seul avec l'écran : `SettingsScreen`
    // a sa PROPRE instance de `useProfile()`, sur le point d'être démontée (l'écran
    // repasse à `home` juste au-dessus) — écrire depuis là-bas ne mettrait à jour
    // qu'un état qui va disparaître. Seule CETTE instance-ci, dont dépendent le rail
    // latéral (`firstName`) et la garde d'onboarding, doit être réécrite ici.
    if (importedProfile) saveProfile(importedProfile);
    // Affiché à l'arrivée : l'écran des réglages a déjà disparu.
    showNotice({ message: summary });
  }

  const openGoalDetail = (goal: Goal) => go(() => {
    setGoalDetail(goal);
    setGoalOrigin(screen === 'home' ? 'home' : 'goals');
    setGoalFromHabit(false);
    setScreen('goalDetail');
  });

  const openGoalCreate = () => go(() => {
    setGoalCreateOrigin(screen === 'goalForm' ? goalCreateOrigin : screen === 'home' || screen === 'manage' || screen === 'stats' ? screen : 'goals');
    setEditingGoal(null);
    setFormId((id) => id + 1);
    setScreen('goalForm');
  });

  const openGoalEdit = (goal: Goal) => go(() => {
    setEditingGoal(goal);
    setScreen('goalForm');
  });

  async function handleGoalSubmit(draft: GoalDraft, steps: string[]) {
    if (editingGoal) {
      // Même logique que handleSubmit (habitudes) : retour à la fiche avec les
      // champs modifiés reflétés immédiatement, pas d'attente du re-fetch.
      await updateGoal(editingGoal.id, draft);
      go(() => {
        setGoalDetail({ ...editingGoal, ...draft });
        setEditingGoal(null);
        setScreen('goalDetail');
      });
      confirmSaved('Modifications enregistrées.');
    } else {
      await createGoal(draft, steps);
      showNotice({
        message: `« ${draft.title} » est ajouté.`,
        // Le message peut suivre sur un autre écran, où une saisie serait en cours.
        action: { label: 'Un autre', description: 'En créer un autre', run: () => leave(openGoalCreate) },
        seconds: 10,
      });
      show('goals');
    }
  }

  async function handleAbandonGoal() {
    if (editingGoal) await changeGoalStatus(editingGoal, 'abandoned');
    go(() => {
      setEditingGoal(null);
      setGoalDetail(null);
      setScreen('goals');
    });
  }

  const [popup,setPopup]=useState<'create'|'task'|'personal'>();
  const createHere = () => leave(() => setPopup('create'));
  const closePopup=()=>setPopup(undefined);
  const [shortcuts] = useShortcutsEnabled();
  useShortcuts(shortcuts && profile !== null, {
    onCreate: createHere,
    onTab: (index) => leave(() => show(TABS[index]!.id)),
  });

  const showTabbed =
    screen === 'home' || screen === 'stats' || screen === 'goals' || screen === 'badges' || screen === 'activity';

  if (!profile) {
    return (
      <div className="h-dvh w-full overflow-hidden">
        <div className={FRAME_BASE}>
          <main className="scrollarea flex-1 overflow-y-auto overflow-x-hidden">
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
        <a href="#contenu-principal" className="skip-link" onClick={(event) => { event.preventDefault(); scroller.current?.focus({ preventScroll: true }); }}>Aller au contenu principal</a>
        {popup==='create'&&<Panel title="Que veux-tu ajouter ?" close={closePopup}>
          <button className="rounded-card bg-frame p-5 text-left font-bold" onClick={()=>{closePopup();openCreate()}}>Une habitude</button>
          <button className="rounded-card bg-frame p-5 text-left font-bold" onClick={()=>{closePopup();openGoalCreate()}}>Un objectif</button>
          <button className="rounded-card bg-frame p-5 text-left font-bold" onClick={()=>setPopup('task')}>Une tâche</button>
        </Panel>}
        {popup==='task'&&<TaskEditor initial={dayKey(new Date())} close={closePopup}/>}
        {popup==='personal'&&<Panel title="Menu personnel" close={closePopup}>
          {([['settings','Profil et réglages'],['private','Espace privé'],['badges','Réussites'],['activity','Activité']] as const).map(([id,label])=>
            <button className="min-h-12 text-left font-bold" key={id} onClick={()=>{closePopup();show(id)}}>{label}</button>)}
        </Panel>}
        <SideNav
          current={showTabbed ? (screen as TabbedScreen) : null}
          onNavigate={(s) => leave(() => show(s))}
          onCreate={createHere}
          onOpenSettings={() => leave(() => show('settings'))}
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
          {/* `<main>` : point de saut du lecteur d'écran, qui n'a sinon aucun moyen
              d'atteindre le contenu sans retraverser la navigation à chaque écran. */}
          <main
            id="contenu-principal"
            tabIndex={-1}
            ref={scroller}
            onScroll={rememberPosition}
            className="pagescroll relative flex-1 overflow-y-auto overflow-x-hidden"
          >
            {going && <Waiting className="pointer-events-none fixed inset-x-0 top-1/2 z-40" />}
            {/* Au-dessus de tous les écrans : elle garde le précédent affiché pendant
                que le suivant arrive, et ne sert donc qu'à un démarrage hors accueil. */}
            <Suspense fallback={<Waiting className="py-16" />}>
              <Kept screen="home" current={screen}>
                <Today name={profile.firstName} manage={()=>show('manage')} open={openDetail} goal={openGoalDetail}
                  goals={()=>show('goals')} personal={()=>setPopup('personal')} create={openCreate}/>
              </Kept>
              <Kept screen="manage" current={screen}>
                <HomeScreen
                  onBack={goBackSafely}
                  onOpenHabit={openDetail}
                  onOpenSettings={() => show('settings')}
                  onCreate={openCreate}
                  freshStart={freshStart}
                  onOpenYear={openYear}
                />
              </Kept>
              <Kept screen="goals" current={screen}>
                <GoalsScreen onOpenGoal={openGoalDetail} onCreate={openGoalCreate} />
              </Kept>
              <Kept screen="stats" current={screen}>
                <StatsScreen onOpenBadges={()=>show('badges')} onOpenActivity={() => show('activity')} onOpenYear={() => openYear()} />
              </Kept>

              {/* Frontière d'erreur PAR ÉCRAN, hors de la navigation : un écran qui
                  casse n'emporte plus l'app entière. `key={screen}` la réarme au
                  changement d'onglet — sinon l'erreur survivrait à la navigation. */}
              <ErrorBoundary key={screen} variant="ecran">
                {screen === 'detail' && detail && (
                  <HabitDetail
                    key={detail.id}
                    habit={detail}
                    knownLogs={detailLogs}
                    parent={habitFromGoal ? 'Objectif' : habitOrigin === 'manage' ? 'Gérer mes habitudes' : 'Aujourd’hui'}
                    onBack={goBack}
                    onEdit={openEdit}
                    onOpenGoal={openGoalOfHabit}
                  />
                )}

                {screen === 'form' && (
                  <HabitForm
                    key={formId}
                    parent={editing ? 'Habitude' : createOrigin === 'manage' ? 'Gérer mes habitudes' : createOrigin === 'goals' ? 'Objectifs' : createOrigin === 'stats' ? 'Progression' : 'Aujourd’hui'}
                    {...(editing
                      ? { habit: editing, onArchive: handleArchive, onDelete: handleDelete }
                      : template
                        ? { template }
                        : {})}
                    onSubmit={handleSubmit}
                    onCancel={goBackSafely}
                  />
                )}

                {screen === 'year' && (
                  <YearScreen
                    startYear={offeredYear}
                    parent={yearOrigin === 'stats' ? 'Progression' : 'Gérer mes habitudes'}
                    onBack={goBack}
                  />
                )}
                {screen === 'badges' && <BadgesScreen onBack={goBackSafely} />}
                {screen === 'activity' && <ActivityScreen onBack={goBackSafely} />}

                {screen === 'settings' && (
                  <SettingsScreen
                    onBack={goBack}
                    onImported={handleImported}
                    onOpenPrivate={() => show('private')}
                  />
                )}

                {screen === 'private' && (
                  <PrivateGate onBack={goBackSafely} parent={privateOrigin === 'settings' ? 'Réglages' : 'Menu personnel'}>
                    <PrivateScreen onBack={goBackSafely} parent={privateOrigin === 'settings' ? 'Réglages' : 'Menu personnel'} />
                  </PrivateGate>
                )}

                {screen === 'goalDetail' && goalDetail && (
                  <GoalDetailScreen
                    key={goalDetail.id}
                    goal={goalDetail}
                    parent={goalFromHabit ? 'Habitude' : goalOrigin === 'home' ? 'Aujourd’hui' : 'Objectifs'}
                    onOpenHabit={(habit, logs) => leave(() => openHabitOfGoal(habit, logs))}
                    onBack={goBackSafely}
                    onEdit={(goal) => leave(() => openGoalEdit(goal))}
                  />
                )}

                {screen === 'goalForm' && (
                  <GoalForm
                    key={formId}
                    parent={editingGoal ? 'Objectif' : goalCreateOrigin === 'home' ? 'Aujourd’hui' : goalCreateOrigin === 'manage' ? 'Gérer mes habitudes' : goalCreateOrigin === 'stats' ? 'Progression' : 'Objectifs'}
                    {...(editingGoal ? { goal: editingGoal, onAbandon: handleAbandonGoal } : {})}
                    onSubmit={handleGoalSubmit}
                    onCancel={goBackSafely}
                  />
                )}
              </ErrorBoundary>
            </Suspense>
          </main>

          <NoticeBar />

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
              onNavigate={show}
              onCreate={createHere}
            />
          )}
        </div>
      </div>
      <LeaveDialog />
    </div>
  );
}
