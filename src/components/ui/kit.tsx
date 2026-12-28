import { useId, type ReactNode } from 'react';
import type { Habit } from '../../db/types.ts';
import { Icon, type IconName } from './Icon.tsx';

/**
 * Briques communes à tous les écrans. Tout ce qui se répète d'un écran à l'autre
 * vit ici : une retouche de champ ou de bouton se fait une fois.
 */

/**
 * Largeur d'une page, commune à l'en-tête et au contenu : les deux s'alignent sur
 * les mêmes bords. Fluide jusqu'à 1600 px, au-delà les lignes deviendraient
 * trop longues à suivre de l'œil.
 */
export const pageWidth = 'mx-auto w-full max-w-[1600px] px-5 md:px-7 xl:px-8 2xl:px-10';

/* Même hauteur minimale de 48 px sur mobile et ordinateur. */
export const inputClass =
  'w-full min-w-0 rounded-chip border border-control bg-surface px-3.5 py-3 text-base text-ink ' +
  'min-h-12 outline-none placeholder:text-faint focus:border-ink aria-invalid:border-danger';

/** Le bouton répond dès l'appui, partout de la même façon, avant même que l'action aboutisse. */
export const press = 'transition duration-150 active:scale-[0.97]';

const button =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-chip px-5 text-base font-semibold ' +
  `${press} hover:shadow-[0_0_0_2px_var(--color-control)] disabled:opacity-40`;

/** Carte entièrement cliquable : le survol le dit, puisqu'à la souris rien d'autre ne le dit. */
export const clickableCard =
  'cursor-pointer transition-shadow hover:shadow-[0_0_0_2px_var(--color-line)]';
export const primaryButton = `${button} border border-action-primary-border bg-action-primary text-on-action-primary`;
export const secondaryButton = `${button} border border-control bg-surface text-ink`;
export const createButton = `${button} border border-action-create-border bg-action-create text-on-action-create`;
export const dangerButton = `${button} bg-danger text-frame`;

/** Bouton rond d'en-tête (retour, modifier, réglages…). */
export function IconButton({
  icon,
  label,
  onClick,
  pressed,
  disabled,
  labelled,
  className = 'text-muted hover:text-ink',
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  /** Écrit aussi le libellé dès la tablette : la place y est, autant ne rien faire deviner. */
  labelled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-chip ${press} disabled:opacity-30 ${
        labelled ? 'md:w-auto md:gap-2 md:px-4' : ''
      } ${className}`}
    >
      <Icon name={icon} size={22} stroke={1.9} className={labelled ? 'md:h-[18px] md:w-[18px]' : ''} />
      {labelled && <span className="hidden text-sm font-semibold md:inline">{label}</span>}
    </button>
  );
}

/**
 * Barre d'en-tête d'une page web : même hauteur, même filet et mêmes marges sur
 * tous les écrans, collée en haut dès la tablette. Au téléphone chaque en-tête
 * garde sa propre forme.
 */
const headerBar = 'bg-frame md:sticky md:top-0 md:z-20 md:border-b md:border-line';
const headerRow = `${pageWidth} md:flex md:min-h-[72px] md:flex-row md:items-center md:justify-between md:gap-6 md:py-3`;

/** En-tête d'un écran principal : titre, contexte, actions. */
export function PageHeader({
  title,
  subtitle,
  children,
  onBack,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Actions : à droite sur grand écran, sous le titre au téléphone. */
  children?: ReactNode;
  onBack?: () => void;
}) {
  return (
    <header className={headerBar}>
      <div className={`${headerRow} flex flex-wrap items-center justify-between gap-x-3 gap-y-4 pt-6`}>
        {/* Au moins le mot le plus long : les actions restent à côté du titre tant qu'il tient. */}
        <div className="w-full min-w-0 sm:w-auto sm:flex-1">
          <div className="flex min-w-0 items-center gap-2">
            {onBack && <IconButton icon="chevronLeft" label="Retour" onClick={onBack} />}
            <h1 className="min-w-0 break-words text-3xl font-extrabold leading-tight tracking-tight text-ink md:text-4xl">{title}</h1>
          </div>
          {subtitle && <p className="mt-1 text-base text-muted md:mt-0 md:text-sm">{subtitle}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}

/** En-tête d'un écran secondaire (fiche, formulaire, réglages). */
export function BackHeader({
  title,
  parent,
  onBack,
  children,
  asHeading = true,
}: {
  title: string;
  /** Écran d'où l'on vient : grand écran, il précède le titre en fil d'Ariane. */
  parent?: string;
  onBack: () => void;
  /** Action de droite ; sans elle, un contrepoids garde le titre centré. */
  children?: ReactNode;
  asHeading?: boolean;
}) {
  return (
    <header className={`${headerBar} sticky top-0 z-10`}>
      <div className={`${headerRow} flex items-center justify-between gap-2 py-2.5 !pl-2.5 !pr-2.5 md:!pl-5 md:!pr-7 xl:!pr-8 2xl:!pl-7 2xl:!pr-10`}>
        <div className="contents min-w-0 md:flex md:items-center md:gap-1.5">
          <IconButton icon="chevronLeft" label="Retour" onClick={onBack} />
          {parent && (
            <span aria-hidden="true" className="hidden shrink-0 text-base text-muted md:block">
              {parent} <span className="mx-1 text-faint">/</span>
            </span>
          )}
          <div role={asHeading ? 'heading' : undefined} aria-level={asHeading ? 1 : undefined} className="min-w-0 break-words text-base font-bold text-ink md:text-xl md:font-extrabold md:tracking-tight">
            {title}
          </div>
        </div>
        {children ?? <span className="h-11 w-11 shrink-0 md:hidden" />}
      </div>
    </header>
  );
}

/** Tuile d'habitude : l'aplat de sa couleur, l'icône à l'encre. */
export function HabitTile({
  habit,
  size = 44,
}: {
  habit: Pick<Habit, 'color' | 'icon'>;
  size?: number;
}) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-chip text-on-color"
      style={{ width: size, height: size, background: habit.color }}
    >
      <Icon name={habit.icon} size={Math.round(size * 0.5)} stroke={1.9} />
    </span>
  );
}

/**
 * Choix exclusif entre deux à quatre options courtes. Le trait sous le choix actif
 * ajoute un signal visuel au bleu et les libellés peuvent se répartir sur deux lignes.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  className = '',
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  label?: string;
}) {
  return (
    <div role={label ? 'group' : undefined} aria-label={label} className={`flex min-w-0 flex-wrap gap-1 rounded-chip border border-control bg-surface p-[3px] ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={o.value === value}
          className={`relative min-h-11 min-w-0 flex-auto rounded-inner px-2 text-sm font-semibold transition-colors ${
            o.value === value ? 'bg-action-primary text-on-action-primary' : 'text-ink hover:bg-surface-2'
          }`}
        >
          {o.label}
          {o.value === value && <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-current" />}
        </button>
      ))}
    </div>
  );
}

/** Pastille à bascule : filtre, suggestion d'unité ou de catégorie. */
export function Chip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium ${press} ${
        active ? 'border-action-primary-border bg-action-primary text-on-action-primary' : 'border-control bg-surface text-ink hover:bg-surface-2'
      }`}
    >
      {active && <Icon name="check" size={14} />}{label}
    </button>
  );
}

/** Rail de progression, dans la couleur de l'habitude quand il y en a une. */
export function ProgressBar({ pct, color = 'var(--color-progress)' }: { pct: number; color?: string }) {
  return (
    <div role="progressbar" aria-label="Progression" aria-valuenow={Math.min(100,Math.max(0,pct))} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-surface-2">
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width: `${Math.min(100,Math.max(0,pct))}%`, background: color }}
      />
    </div>
  );
}

/**
 * Intitulé d'un champ. Avec `htmlFor` (contrôle unique) c'est un vrai `<label>` ;
 * sans (groupe de boutons), le groupe est nommé par `aria-labelledby`.
 *
 * `optional` : le même mot partout, et seulement là où l'on peut passer. `error` se place
 * juste sous le champ (cf. `useFormCheck`).
 */
export function Field({
  label,
  htmlFor,
  hint,
  optional,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  optional?: boolean;
  error?: string | undefined;
  children: ReactNode;
}) {
  const aside = optional ? 'facultatif' : hint;
  const id = useId();
  const style = 'mb-2 block text-sm font-semibold text-ink';
  const content = (
    <>
      {label}
      {aside && <span className="font-normal text-muted"> ({aside})</span>}
    </>
  );
  const problem = error && <FieldError {...(htmlFor ? { id: `${htmlFor}-erreur` } : {})}>{error}</FieldError>;
  return htmlFor ? (
    <div>
      <label htmlFor={htmlFor} className={style}>
        {content}
      </label>
      {children}
      {problem}
    </div>
  ) : (
    <div role="group" aria-labelledby={id}>
      <div id={id} className={style}>
        {content}
      </div>
      {children}
      {problem}
    </div>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-2 text-sm text-danger">
      {children}
    </p>
  );
}

/**
 * Bas d'un formulaire : deux actions explicites sur mobile, alignées à gauche
 * sur la colonne du formulaire sur ordinateur.
 */
export function FormActions({
  onSubmit,
  onCancel,
  label = 'Enregistrer',
}: {
  /** Ce que fait le bouton, en toutes lettres. */
  label?: string;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="sticky bottom-0 z-10 bg-frame pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:pb-3">
      <div className={pageWidth}>
        <div className="mx-auto flex max-w-[640px] flex-col gap-2 md:flex-row">
          <button
            onClick={onSubmit}
            className={`${primaryButton} w-full md:w-auto md:min-w-44`}
          >
            {label}
          </button>
          <button onClick={onCancel} className={secondaryButton}>Annuler</button>
        </div>
      </div>
    </div>
  );
}

/** Bas d'une feuille qu'on enregistre : renoncer, ou faire ce que dit le bouton. */
export function SheetActions({ label, onCancel }: { label: string; onCancel: () => void }) {
  return (
    <div className="mt-6 flex gap-2">
      <button type="button" onClick={onCancel} className={`${secondaryButton} flex-1`}>
        Annuler
      </button>
      <button type="submit" className={`${primaryButton} flex-1`}>
        {label}
      </button>
    </div>
  );
}

/** Rien à montrer : dit pourquoi, et propose la suite. */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-card border border-dashed border-control px-6 py-10 text-center text-base text-muted">
      <div className="max-w-[36ch]">{children}</div>
      {action}
    </div>
  );
}
