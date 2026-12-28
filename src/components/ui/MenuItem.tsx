import { Icon, type IconName } from './Icon.tsx';

/** Une ligne de menu (menu personnel, options d'une fiche). */
export function MenuItem({ icon, label, onClick, danger }: { icon: IconName; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[53px] w-full items-center gap-4 rounded-[14px] px-3 text-left text-base font-semibold hover:bg-hover active:bg-pressed ${danger ? 'text-danger' : 'text-ink'}`}
    >
      <Icon name={icon} size={20} className={danger ? '' : 'text-action-link'} />
      {label}
    </button>
  );
}
