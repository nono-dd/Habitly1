import { Icon, type IconName } from '../ui/Icon.tsx';
import { press } from '../ui/kit.tsx';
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
  const createLabel = 'Créer';
  return (
    <nav className="hability-rail hidden w-[92px] shrink-0 flex-col overflow-y-auto bg-nav px-2 pb-4 pt-4 md:flex xl:w-[232px] xl:px-3.5">
      <div className="flex flex-col items-center gap-2 xl:items-start xl:px-2">
        <Logo onBlue className="w-[72px] xl:w-[136px]" />
        {firstName && (
          <div className="hidden max-w-full truncate text-sm text-on-nav xl:block">{firstName}</div>
        )}
      </div>

      <button
        onClick={onCreate}
        aria-label={createLabel}
        title={createLabel}
        className={`mx-auto mt-6 flex h-12 w-12 shrink-0 items-center justify-center gap-2 rounded-chip border border-nav-create-border bg-action-create text-sm font-semibold text-on-action-create hover:bg-action-create-hover active:bg-action-create-pressed xl:mx-0 xl:h-11 xl:w-full ${press}`}
      >
        <Icon name="plus" size={18} stroke={2.2} />
        <span className="hidden xl:inline">{createLabel}</span>
      </button>

      <div className="mt-5 flex flex-col gap-1">
        {TABS.slice(0, 3).map((t) => (
          <SideItem key={t.id} {...t} active={current === t.id} onClick={() => onNavigate(t.id)} />
        ))}
      </div>

      <div className="mt-auto pt-5">
        <SideItem icon="settings" label="Réglages" active={settingsActive} onClick={onOpenSettings} />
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
      className={`flex w-full shrink-0 flex-col items-center gap-1 rounded-chip px-1 py-2.5 text-xs tracking-tight ${press} xl:flex-row xl:gap-3 xl:px-3 xl:py-2.5 xl:text-left xl:text-sm xl:tracking-normal ${
        active
          ? 'bg-brand-white font-extrabold text-brand-blue'
          : 'font-medium text-on-nav hover:bg-brand-night/30'
      }`}
    >
      <Icon name={icon} size={20} stroke={1.8} />
      {label}
    </button>
  );
}
