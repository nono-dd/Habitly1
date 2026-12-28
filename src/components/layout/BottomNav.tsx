import { Icon, type IconName } from '../ui/Icon.tsx';
import { press } from '../ui/kit.tsx';
import { TABS_BARRE_BASSE, type TabbedScreen } from './tabs.ts';

export type { TabbedScreen };

interface BottomNavProps {
  current: TabbedScreen;
  onNavigate: (screen: TabbedScreen) => void;
  /** Création contextuelle : habitude partout, objectif depuis l'onglet Objectifs
   *  (l'action est choisie par App, le libellé doit rester synchronisé ici). */
  onCreate: () => void;
}

/**
 * Barre de navigation du bas. Dès la tablette (`md`), elle cède la place à la
 * navigation latérale (cf. SideNav). La création tient DANS la barre : en relief, elle
 * rognait la dernière ligne de la liste.
 */
export function BottomNav({ current, onNavigate, onCreate }: BottomNavProps) {
  const gauche = TABS_BARRE_BASSE;

  return (
    // pb : dégage la zone du geste système / indicateur d'accueil.
    <nav className="flex shrink-0 items-center border-t border-line bg-frame px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 md:hidden">
      {gauche.map((t) => (
        <NavItem key={t.id} {...t} active={current === t.id} onClick={() => onNavigate(t.id)} />
      ))}

      <button
        onClick={onCreate}
        aria-label="Créer"
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-chip border border-action-create-border bg-action-create text-on-action-create hover:bg-action-create-hover active:bg-action-create-pressed ${press}`}
      >
        <Icon name="plus" size={26} stroke={2.6} />
      </button>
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
      className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 ${press} ${
        active ? 'rounded-2xl bg-brand-blue text-white' : 'text-faint'
      }`}
    >
      <Icon name={icon} size={24} stroke={active ? 2.4 : 1.8} />
      <span className={`text-2xs tracking-tight ${active ? 'font-bold' : 'font-medium'}`}>{label}</span>
    </button>
  );
}
