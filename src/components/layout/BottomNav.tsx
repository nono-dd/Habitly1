import { Icon, type IconName } from '../ui/Icon.tsx';

export type TabbedScreen = 'home' | 'stats' | 'badges' | 'activity';

interface BottomNavProps {
  current: TabbedScreen;
  onNavigate: (screen: TabbedScreen) => void;
  onCreate: () => void;
}

const TABS: { id: TabbedScreen; icon: IconName; label: string }[] = [
  { id: 'home', icon: 'home', label: 'Aujourd’hui' },
  { id: 'stats', icon: 'barChart', label: 'Stats' },
  { id: 'badges', icon: 'award', label: 'Réussites' },
  { id: 'activity', icon: 'activity', label: 'Activité' },
];

/** Barre de navigation du bas (cf. design). Le bouton central « + » crée une habitude.
 *  Les onglets Stats / Réussites / Activité sont des écrans Phase 2 (stub). */
export function BottomNav({ current, onNavigate, onCreate }: BottomNavProps) {
  const left = TABS.slice(0, 2);
  const right = TABS.slice(2);

  return (
    <nav className="flex shrink-0 items-center justify-around border-t border-line-soft bg-frame px-3.5 pb-5 pt-2.5">
      {left.map((t) => (
        <NavItem key={t.id} {...t} active={current === t.id} onClick={() => onNavigate(t.id)} />
      ))}

      <button
        onClick={onCreate}
        aria-label="Nouvelle habitude"
        className="-mt-6 flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-accent text-frame shadow-[0_8px_22px_rgba(124,139,255,.35)]"
      >
        <Icon name="plus" size={24} stroke={2.2} />
      </button>

      {right.map((t) => (
        <NavItem key={t.id} {...t} active={current === t.id} onClick={() => onNavigate(t.id)} />
      ))}
    </nav>
  );
}

function NavItem({
  icon,
  label,
  active,
  onClick,
}: {
  icon: IconName;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-1 flex-col items-center gap-1 ${active ? 'text-ink' : 'text-faint'}`}
    >
      <Icon name={icon} size={22} stroke={1.8} />
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  );
}
