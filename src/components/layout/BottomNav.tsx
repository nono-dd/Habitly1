import { Icon, type IconName } from '../ui/Icon.tsx';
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
 * Barre de navigation du bas. L'onglet actif est souligné par une pastille
 * accent — pas seulement un changement de gris. À partir de `lg`, elle cède la
 * place au rail latéral (cf. SideNav).
 *
 * Le bouton central « Ajouter » est un bouton plein en relief, détaché de la
 * rangée, comme dans la maquette d'origine (`design/01homecompact.png`). Il
 * avait dérivé en simple onglet plat rendu dans `text-faint` : la couleur la
 * plus pâle de la palette portait l'action de création principale, qui était
 * donc l'élément le moins visible de l'écran.
 */
export function BottomNav({ current, onNavigate, onCreate }: BottomNavProps) {
  const gauche = TABS_BARRE_BASSE.slice(0, 2);
  const droite = TABS_BARRE_BASSE.slice(2);

  return (
    // pb : en plein écran (< sm) la barre touche le bord bas de l'écran — on
    // dégage la zone du geste système/indicateur d'accueil.
    <nav className="flex shrink-0 items-center justify-around border-t border-line-soft bg-frame px-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 lg:hidden">
      {gauche.map((t) => (
        <NavItem key={t.id} {...t} active={current === t.id} onClick={() => onNavigate(t.id)} />
      ))}

      {/* `-mt-6` : le bouton chevauche le bord haut de la barre, ce qui le sort
          de la rangée sans lui faire prendre de la hauteur. Pas de libellé — sa
          forme et sa couleur le désignent, et l'`aria-label` dit le reste. */}
      <button
        onClick={onCreate}
        aria-label={current === 'goals' ? 'Nouvel objectif' : 'Nouvelle habitude'}
        className="-mt-6 flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent text-frame shadow-[0_8px_20px_rgba(124,139,255,.35)] transition-transform duration-150 active:scale-90"
      >
        <Icon name="plus" size={26} stroke={2.2} />
      </button>

      {droite.map((t) => (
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
      <span className="text-2xs font-medium transition-colors duration-200">{label}</span>
    </button>
  );
}
