import { Icon, type IconName } from '../ui/Icon.tsx';
import { Logo } from '../ui/Logo.tsx';
import { TABS, type TabbedScreen } from './tabs.ts';

interface SideNavProps {
  /** `null` sur les écrans hors onglets (détail, formulaire, réglages…) : la barre
   *  reste affichée — comportement attendu sur desktop — mais sans onglet actif. */
  current: TabbedScreen | null;
  onNavigate: (screen: TabbedScreen) => void;
  /** Même action contextuelle que la barre du bas (habitude / objectif). */
  onCreate: () => void;
  onOpenSettings: () => void;
  settingsActive: boolean;
  firstName?: string | undefined;
}

/**
 * Navigation latérale, visible depuis tous les écrans dès la tablette (`md`).
 * Deux largeurs d'une même barre : un rail d'icônes légendées sur tablette et
 * petit portable, qui laisse la place au contenu, puis la barre complète à
 * partir de `xl`. Au téléphone, c'est la barre du bas (cf. BottomNav).
 */
export function SideNav({
  current,
  onNavigate,
  onCreate,
  onOpenSettings,
  settingsActive,
  firstName,
}: SideNavProps) {
  const createLabel = current === 'goals' ? 'Nouvel objectif' : 'Nouvelle habitude';
  return (
    <nav className="hidden w-[92px] shrink-0 flex-col overflow-y-auto border-r border-line bg-frame px-2 pb-4 pt-4 md:flex xl:w-[232px] xl:px-3.5">
      <div className="flex items-center justify-center gap-3 xl:justify-start xl:px-2">
        <Logo size={36} />
        <div className="hidden min-w-0 xl:block">
          <div className="truncate text-base font-extrabold tracking-tight text-ink">
            Suivi d’habitudes
          </div>
          {firstName && <div className="truncate text-xs text-muted">{firstName}</div>}
        </div>
      </div>

      <button
        onClick={onCreate}
        aria-label={createLabel}
        title={createLabel}
        className="mx-auto mt-6 flex h-12 w-12 shrink-0 items-center justify-center gap-2 rounded-chip bg-ink text-sm font-semibold text-frame transition duration-150 hover:opacity-85 active:scale-[0.98] xl:mx-0 xl:h-11 xl:w-full"
      >
        <Icon name="plus" size={18} stroke={2.2} />
        <span className="hidden xl:inline">{createLabel}</span>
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
      className={`flex w-full shrink-0 flex-col items-center gap-1 rounded-chip px-1 py-2.5 text-xs tracking-tight transition-colors xl:flex-row xl:gap-3 xl:px-3 xl:py-2.5 xl:text-left xl:text-sm xl:tracking-normal ${
        active
          ? 'bg-surface font-extrabold text-ink'
          : 'font-medium text-muted hover:bg-surface hover:text-ink'
      }`}
    >
      <Icon name={icon} size={20} stroke={1.8} />
      {label}
    </button>
  );
}
