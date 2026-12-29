import { Icon, type IconName } from '../ui/Icon.tsx';
import { press } from '../ui/kit.tsx';
import { TABS_BARRE_BASSE, type TabbedScreen } from './tabs.ts';

export type { TabbedScreen };

interface BottomNavProps {
  /** `null` sur un écran sans onglet (profil, réglages) : la barre reste, sans choix marqué. */
  current: TabbedScreen | null;
  onNavigate: (screen: TabbedScreen) => void;
  /** Création contextuelle : habitude partout, objectif depuis l'onglet Objectifs
   *  (l'action est choisie par App, le libellé doit rester synchronisé ici). */
  onCreate: () => void;
}

/**
 * Barre de navigation du téléphone : une pastille blanche qui flotte au-dessus du contenu,
 * et la création à côté, au même arrondi. Un voile dépoli, derrière, efface le contenu qui
 * défile autour et au-dessous. Dès la tablette (`md`), elle cède la place à la
 * navigation latérale (cf. SideNav).
 */
export function BottomNav({ current, onNavigate, onCreate }: BottomNavProps) {
  return (
    <nav className="relative flex items-stretch gap-2.5 md:hidden">
      <span aria-hidden="true" className="voile-nav" />
      <div className="flex min-w-0 flex-1 rounded-[22px] bg-surface/90 p-[5px] shadow-nav backdrop-blur-xl">
        {TABS_BARRE_BASSE.map((t) => (
          <NavItem key={t.id} {...t} active={current === t.id} onClick={() => onNavigate(t.id)} />
        ))}
      </div>
      <button
        onClick={onCreate}
        aria-label="Créer"
        className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-[22px] bg-action-create text-on-action-create shadow-nav hover:bg-action-create-hover active:bg-action-create-pressed ${press}`}
      >
        <Icon name="plus" size={28} stroke={2.4} />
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
      className={`flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] ${press} ${
        active ? 'bg-brand-blue text-white' : 'text-muted hover:bg-hover'
      }`}
    >
      <Icon name={icon} size={20} />
      <span className={`text-[12.5px] leading-tight max-[359px]:text-[11.5px] ${active ? 'font-bold' : 'font-medium'}`}>{label}</span>
    </button>
  );
}
