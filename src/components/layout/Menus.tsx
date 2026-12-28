import { Icon, type IconName } from '../ui/Icon.tsx';
import { MenuItem } from '../ui/MenuItem.tsx';
import { Sheet } from '../ui/Sheet.tsx';
import { IconButton, press } from '../ui/kit.tsx';

const CHOICES: { id: 'habit' | 'goal' | 'task'; icon: IconName; label: string; hint: string }[] = [
  { id: 'habit', icon: 'repeat', label: 'Une habitude', hint: 'À répéter, à ton rythme' },
  { id: 'goal', icon: 'flag', label: 'Un objectif', hint: 'À atteindre, étape par étape' },
  { id: 'task', icon: 'task', label: 'Une tâche', hint: 'À faire une seule fois' },
];

export function CreateMenu({ onChoose, onClose }: { onChoose: (what: 'habit' | 'goal' | 'task') => void; onClose: () => void }) {
  return (
    <Sheet labelledBy="creer-titre" onClose={onClose} look="blanche">
      <div className="mb-4 flex items-center gap-3">
        <h2 id="creer-titre" className="titre min-w-0 flex-1 text-[22px] leading-tight text-ink">
          Que veux-tu ajouter ?
        </h2>
        <IconButton icon="x" label="Fermer" onClick={onClose} className="-mr-2.5 text-ink hover:bg-hover" />
      </div>
      <div className="flex flex-col gap-2.5">
        {CHOICES.map(({ id, icon, label, hint }) => (
          <button
            key={id}
            aria-label={label}
            aria-describedby={`creer-${id}`}
            onClick={() => onChoose(id)}
            className={`flex min-h-[72px] items-center gap-4 rounded-[20px] bg-frame p-3 text-left text-ink hover:bg-pressed ${press}`}
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px] bg-action-create text-on-action-create">
              <Icon name={icon} size={22} />
            </span>
            <span className="min-w-0">
              <span className="block text-[17px] font-bold leading-snug">{label}</span>
              <span id={`creer-${id}`} className="block text-sm text-muted">{hint}</span>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

const PERSONAL: { id: 'profile' | 'private' | 'settings'; icon: IconName; label: string }[] = [
  { id: 'profile', icon: 'user', label: 'Mon profil' },
  { id: 'private', icon: 'lock', label: 'Espace privé' },
  { id: 'settings', icon: 'settings', label: 'Réglages' },
];

/** Ouvert par l'initiale, sous elle. */
export function PersonalMenu({ onChoose, onClose }: { onChoose: (where: 'profile' | 'private' | 'settings') => void; onClose: () => void }) {
  return (
    <Sheet labelledBy="menu-titre" onClose={onClose} look="menu">
      <h2 id="menu-titre" className="sr-only">Menu personnel</h2>
      {PERSONAL.map(({ id, icon, label }) => (
        <MenuItem key={id} icon={icon} label={label} onClick={() => onChoose(id)} />
      ))}
    </Sheet>
  );
}
