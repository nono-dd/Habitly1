import { Icon, type IconName } from '../ui/Icon.tsx';

export type TabbedScreen = 'home' | 'stats' | 'goals' | 'badges' | 'activity';

interface BottomNavProps {
  current: TabbedScreen;
  onNavigate: (screen: TabbedScreen) => void;
  /** Création contextuelle : habitude partout, objectif depuis l'onglet Objectifs
   *  (l'action est choisie par App, le libellé doit rester synchronisé ici). */
  onCreate: () => void;
}

const TABS: { id: TabbedScreen; icon: IconName; label: string }[] = [
  { id: 'home', icon: 'home', label: 'Aujourd’hui' },
  { id: 'stats', icon: 'barChart', label: 'Stats' },
  { id: 'goals', icon: 'target', label: 'Objectifs' },
  { id: 'badges', icon: 'award', label: 'Réussites' },
  { id: 'activity', icon: 'activity', label: 'Activité' },
];

/** Barre de navigation du bas (cf. design). Le bouton central « Ajouter » crée
 *  une habitude (ou un objectif depuis l'onglet Objectifs). L'onglet actif est
 *  souligné par une pastille accent — pas seulement un changement de gris. */
export function BottomNav({ current, onNavigate, onCreate }: BottomNavProps) {
  const left = TABS.slice(0, 2);
  const right = TABS.slice(2);

  return (
    <nav className="flex shrink-0 items-center justify-around border-t border-line-soft bg-frame px-3.5 pb-5 pt-2">
      {left.map((t) => (
        <NavItem key={t.id} {...t} active={current === t.id} onClick={() => onNavigate(t.id)} />
      ))}

      <button
        onClick={onCreate}
        aria-label={current === 'goals' ? 'Nouvel objectif' : 'Nouvelle habitude'}
        className="flex flex-1 flex-col items-center gap-0.5 text-faint transition-transform duration-150 active:scale-90"
      >
        <span className="flex h-[26px] w-[42px] items-center justify-center rounded-full">
          <Icon name="plus" size={22} stroke={1.8} />
        </span>
        <span className="text-[10px] font-medium">Ajouter</span>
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
      className={`flex flex-1 flex-col items-center gap-0.5 transition-transform duration-150 active:scale-90 ${
        active ? 'text-accent' : 'text-faint'
      }`}
    >
      {/* Pastille de taille fixe : seul le fond apparaît, aucun décalage de mise en page. */}
      <span
        className={`flex h-[26px] w-[42px] items-center justify-center rounded-full transition-colors duration-200 ${
          active ? 'bg-accent/15' : 'bg-transparent'
        }`}
      >
        <Icon name={icon} size={22} stroke={1.8} />
      </span>
      <span className="text-[10px] font-medium transition-colors duration-200">{label}</span>
    </button>
  );
}
