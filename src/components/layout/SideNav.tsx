import { Icon, type IconName } from '../ui/Icon.tsx';
import { TABS, type TabbedScreen } from './tabs.ts';

interface SideNavProps {
  /** `null` sur les écrans hors onglets (détail, formulaire, réglages…) : le rail
   *  reste affiché — comportement attendu sur desktop — mais sans onglet actif. */
  current: TabbedScreen | null;
  onNavigate: (screen: TabbedScreen) => void;
  /** Même action contextuelle que la barre du bas (habitude / objectif). */
  onCreate: () => void;
  onOpenSettings: () => void;
  settingsActive: boolean;
  firstName?: string | undefined;
}

/** Rail de navigation latéral, affiché uniquement à partir de `lg` — sur grand
 *  écran la barre du bas (zone du pouce) n'a plus de sens : la navigation vit à
 *  gauche et reste visible depuis tous les écrans, y compris ceux qui masquent
 *  la barre du bas sur mobile. */
export function SideNav({
  current,
  onNavigate,
  onCreate,
  onOpenSettings,
  settingsActive,
  firstName,
}: SideNavProps) {
  return (
    <nav className="hidden w-[248px] shrink-0 flex-col border-r border-line-soft bg-frame px-3.5 pb-5 pt-6 lg:flex">
      <div className="flex items-center gap-2.5 px-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
          <Icon name="flame" size={19} stroke={1.9} />
        </span>
        <div className="min-w-0">
          <div className="truncate font-display text-[15px] font-semibold tracking-tight text-ink">
            Suivi d’habitudes
          </div>
          {firstName && <div className="truncate text-[11.5px] text-faint">{firstName}</div>}
        </div>
      </div>

      <button
        onClick={onCreate}
        className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-[13.5px] font-medium text-frame transition-opacity hover:opacity-90"
      >
        <Icon name="plus" size={17} stroke={2} />
        {current === 'goals' ? 'Nouvel objectif' : 'Nouvelle habitude'}
      </button>

      <div className="mt-5 flex flex-col gap-1">
        {TABS.map((t) => (
          <SideItem
            key={t.id}
            {...t}
            active={current === t.id}
            onClick={() => onNavigate(t.id)}
          />
        ))}
      </div>

      <div className="mt-auto pt-5">
        <SideItem
          icon="settings"
          label="Réglages"
          active={settingsActive}
          onClick={onOpenSettings}
        />
      </div>
    </nav>
  );
}

function SideItem({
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
      className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-[13.5px] font-medium transition-colors ${
        active ? 'bg-accent/15 text-accent' : 'text-muted hover:bg-surface hover:text-ink'
      }`}
    >
      <Icon name={icon} size={19} stroke={1.8} />
      {label}
    </button>
  );
}
