import { useId, type ReactNode } from 'react';
import type { Habit } from '../../db/types.ts';
import { habitTint } from '../../constants/categoryColors.ts';
import { Icon, type IconName } from './Icon.tsx';
import { usePersonalMenu } from './personalMenu.ts';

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
  'w-full min-w-0 rounded-chip border border-control bg-surface px-4 py-2.5 text-base text-ink ' +
  'min-h-12 placeholder:text-faint hover:border-ink focus:border-action-primary aria-invalid:border-danger ' +
  'disabled:border-line disabled:bg-frame disabled:text-muted';

/** Le bouton répond dès l'appui, partout de la même façon, avant même que l'action aboutisse. */
export const press = 'transition duration-150 active:scale-[0.97]';

/* Le survol et l'appui changent la teinte du fond ; aucun état ne baisse l'opacité du texte. */
const button =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-chip border px-[19px] text-base font-semibold ' +
  `leading-tight ${press} disabled:cursor-not-allowed disabled:border-transparent disabled:bg-surface disabled:text-muted`;

/** Carte entièrement cliquable : le survol le dit, puisqu'à la souris rien d'autre ne le dit. */
export const clickableCard =
  'cursor-pointer transition-shadow hover:shadow-[0_0_0_2px_var(--color-line)]';
export const primaryButton = `${button} border-transparent bg-action-primary text-on-action-primary hover:bg-action-primary-hover active:bg-action-primary-pressed`;
export const secondaryButton = `${button} border-control bg-surface text-ink hover:bg-hover active:bg-pressed`;
export const createButton = `${button} border-transparent bg-action-create text-on-action-create hover:bg-action-create-hover active:bg-action-create-pressed`;
export const dangerButton = `${button} border-transparent bg-danger text-white hover:bg-danger-hover active:bg-danger-pressed`;
/** Accès discret, dans un titre ou une ligne. */
export const linkButton =
  'inline-flex min-h-11 items-center gap-2 rounded-chip text-left text-base font-semibold text-action-link ' +
  'underline-offset-4 hover:underline disabled:text-muted';

/** Bouton rond d'en-tête (retour, modifier, réglages…). */
export function IconButton({
  icon,
  label,
  onClick,
  pressed,
  disabled,
  labelled,
  className = 'max-md:text-inherit hover:bg-ink/10 active:bg-ink/15 md:text-ink',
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
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-chip ${press} disabled:text-muted ${
        labelled ? 'md:w-auto md:gap-2 md:px-4' : ''
      } ${className}`}
    >
      <Icon name={icon} size={22} className={labelled ? 'md:h-[18px] md:w-[18px]' : ''} />
      {labelled && <span className="hidden text-sm font-semibold md:inline">{label}</span>}
    </button>
  );
}

/** L'initiale, dans l'en-tête de chaque écran : ouvre le menu personnel. */
export function Avatar({ className = '' }: { className?: string }) {
  const menu = usePersonalMenu();
  if (!menu) return null;
  return (
    <button
      type="button"
      aria-label="Menu personnel"
      onClick={menu.open}
      className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-base font-bold text-brand-blue ${press} ${className}`}
    >
      {menu.initial || <Icon name="user" size={24} />}
    </button>
  );
}

/**
 * En-tête : au téléphone, la bande bleue aux coins arrondis (cf. `.bandeau`) ; dès la
 * tablette, une barre claire collée en haut, la même sur tous les écrans.
 */
const headerBar = 'bandeau md:sticky md:top-0 md:z-20 md:border-b md:border-line md:bg-frame md:text-ink';
const headerRow = `${pageWidth} md:flex md:min-h-[72px] md:flex-row md:items-center md:justify-between md:gap-6 md:py-3`;

/** En-tête d'un écran principal : titre, contexte, actions. */
export function PageHeader({
  title,
  subtitle,
  children,
  onBack,
  tabs,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Vues d'un même écran, au bas de la bande. */
  tabs?: ReactNode;
  /** Actions : à droite sur grand écran, sous le titre au téléphone. */
  children?: ReactNode;
  onBack?: () => void;
}) {
  return (
    <header className={headerBar}>
      <div className={`${headerRow} flex flex-wrap items-center justify-between gap-x-3 gap-y-4 pt-7 ${tabs ? 'pb-1.5' : 'pb-6'}`}>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            {onBack && <IconButton icon="arrowLeft" label="Retour" onClick={onBack} className="-ml-2.5 md:ml-0" />}
            <h1 className="titre min-w-0 break-words text-[30px] leading-[1.1] max-[359px]:text-[26px] md:text-3xl">{title}</h1>
          </div>
          {subtitle && <p className="mt-1 text-base text-on-blue md:mt-0 md:text-sm md:text-muted">{subtitle}</p>}
        </div>
        <Avatar className="md:hidden" />
        {tabs && <div className="max-md:w-full">{tabs}</div>}
        {children}
      </div>
    </header>
  );
}

/** Onglets d'un en-tête : le trait dit lequel est ouvert, en plus de la graisse. */
export function HeaderTabs<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="-mt-1 flex flex-wrap gap-x-6 md:mt-0">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 border-b-[3px] text-base ${
            o.value === value
              ? 'border-current font-bold md:border-action-primary'
              : 'border-transparent font-medium text-on-blue hover:border-current md:text-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Faits d'une fiche : un intitulé, une valeur, un filet. */
export function Facts({ items }: { items: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="border-t border-control">
      {items.map(([label, value]) => (
        <div key={label} className="border-b border-control py-2.5">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="break-words text-base font-semibold text-ink first-letter:uppercase">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** En-tête d'un écran secondaire (fiche, formulaire, réglages). */
export function BackHeader({
  title,
  parent,
  onBack,
  children,
  asHeading = true,
  look = 'bande',
  backIcon,
  subtitle,
  step,
  onPrevious,
}: {
  /** Vide : l'écran porte son titre plus bas. */
  title: string;
  /** Écran d'où l'on vient : écrit à côté de la flèche, et en fil d'Ariane sur grand écran. */
  parent?: string;
  onBack: () => void;
  /** Action de droite ; sans elle, le menu personnel. */
  children?: ReactNode;
  asHeading?: boolean;
  /** `nuit` : espace privé. `fermer` : création, une croix et pas de bande. */
  look?: 'bande' | 'nuit' | 'fermer';
  /** Autre chose qu'un simple retour : `parent` le dit alors en entier. */
  backIcon?: IconName;
  subtitle?: ReactNode;
  /** « 1 sur 2 », au-dessus du titre d'une création. */
  step?: string;
  /** Étape précédente d'une création. */
  onPrevious?: (() => void) | undefined;
}) {
  const heading = asHeading ? { role: 'heading', 'aria-level': 1 } : {};
  if (look === 'fermer') {
    return (
      <header className="bg-frame md:sticky md:top-0 md:z-20 md:border-b md:border-line">
        <div className={`${headerRow} pt-3 md:pt-3`}>
          <div className="flex items-center justify-between gap-2 md:order-last">
            {onPrevious ? (
              <button type="button" onClick={onPrevious} className={`-ml-2 flex min-h-11 items-center gap-2 rounded-chip px-2 text-base font-semibold text-ink ${press} hover:bg-pressed`}>
                <Icon name="arrowLeft" size={22} />
                Retour
              </button>
            ) : (
              <span />
            )}
            <IconButton icon="x" label="Fermer" onClick={onBack} className="-mr-2.5 text-ink hover:bg-pressed" />
          </div>
          <div className="min-w-0">
            {step && <p className="mb-0.5 text-sm font-semibold text-muted">{step}</p>}
            <div {...heading} className="titre min-w-0 break-words text-[22px] leading-tight text-ink">{title}</div>
            {subtitle && <p className="mt-1 break-words text-base text-ink">{subtitle}</p>}
          </div>
        </div>
      </header>
    );
  }
  return (
    <header className={`${headerBar} ${look === 'nuit' ? 'bandeau--nuit' : ''}`}>
      <div className={`${headerRow} pb-6 pt-6`}>
        <div className="flex min-h-12 items-center justify-between gap-2 md:contents">
          <button
            type="button"
            onClick={onBack}
            aria-label={backIcon ? parent : 'Retour'}
            className={`-ml-2 flex min-h-11 min-w-0 items-center gap-2 rounded-chip px-2 text-left text-base font-semibold ${press} hover:bg-ink/10`}
          >
            <Icon name={backIcon ?? 'arrowLeft'} size={22} className="shrink-0" />
            <span className="min-w-0 break-words">{parent ?? 'Retour'}</span>
          </button>
          <div className="flex shrink-0 items-center gap-2 md:order-last">{children ?? (look === 'bande' && <Avatar className="md:hidden" />)}</div>
        </div>
        <div className={`min-w-0 md:mr-auto md:mt-0 ${title ? 'mt-3' : ''}`}>
          <div {...(title ? heading : {})} className="titre min-w-0 break-words text-[26px] leading-tight max-[359px]:text-[23px] md:text-2xl">
            {title}
          </div>
          {subtitle && <p className="mt-1 text-base text-on-blue md:text-sm md:text-muted">{subtitle}</p>}
        </div>
      </div>
    </header>
  );
}

/** L'icône d'une habitude, à l'encre : le vert est réservé à ce qui est fait. */
export function HabitTile({
  habit,
  size = 40,
}: {
  habit: Pick<Habit, 'icon' | 'color' | 'category'>;
  size?: number;
}) {
  return (
    <span
      className="tuile flex shrink-0 items-center justify-center text-ink"
      style={{ width: size, height: size, borderRadius: size * 0.32, background: habitTint(habit) }}
    >
      <Icon name={habit.icon} size={Math.round(size * 0.58)} />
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
    <div role={label ? 'group' : undefined} aria-label={label} className={`flex min-w-0 flex-wrap rounded-chip border border-control bg-surface p-[3px] ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={o.value === value}
          className={`relative min-h-11 min-w-0 flex-auto rounded-[9px] px-1.5 pb-1 text-base font-semibold leading-tight transition-colors max-[359px]:text-[15px] ${
            o.value === value ? 'bg-action-primary text-on-action-primary' : 'text-ink hover:bg-hover'
          }`}
        >
          {o.label}
          {o.value === value && <span aria-hidden="true" className="absolute bottom-[5px] left-1/2 h-0.5 w-5 -translate-x-1/2 rounded-full bg-current" />}
        </button>
      ))}
    </div>
  );
}

/** Un choix parmi quelques réponses, une par ligne, avec ce que chacune veut dire. */
export function RadioList<T extends string>({
  options,
  value,
  onChange,
  name,
}: {
  options: readonly { value: T; label: string; hint?: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
  name: string;
}) {
  return (
    <div className="flex flex-col">
      {options.map((o) => (
        <label key={o.value} className="flex min-h-12 cursor-pointer items-start gap-3 py-2.5 text-base leading-snug text-ink">
          <input
            type="radio"
            name={name}
            aria-label={o.label}
            aria-describedby={o.hint ? `${name}-${o.value}` : undefined}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            className="mt-px size-6 shrink-0 accent-action-primary"
          />
          <span className="min-w-0 pt-0.5">
            {o.label}
            {o.hint && <span id={`${name}-${o.value}`} className="block text-sm text-muted">{o.hint}</span>}
          </span>
        </label>
      ))}
    </div>
  );
}

/** Pastille à bascule : filtre, suggestion d'unité ou de catégorie. */
export function Chip({
  label,
  active,
  onClick,
  dot,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  /** Teinte de la catégorie, en pastille devant son nom. */
  dot?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-base font-semibold ${press} ${
        active ? 'border-action-primary bg-action-primary text-on-action-primary' : 'border-control bg-surface text-ink hover:border-ink'
      }`}
    >
      {active ? <Icon name="check" size={18} /> : dot && <span aria-hidden="true" className="size-3 rounded-full" style={{ background: dot }} />}
      {label}
    </button>
  );
}

/** Rail de progression : le vert, toujours. */
export function ProgressBar({ pct }: { pct: number }) {
  return (
    <div role="progressbar" aria-label="Progression" aria-valuenow={Math.min(100,Math.max(0,pct))} aria-valuemin={0} aria-valuemax={100} className="h-2.5 overflow-hidden rounded-full bg-surface-2">
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width: `${Math.min(100,Math.max(0,pct))}%`, background: 'var(--color-progress)' }}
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
  const id = useId();
  const style = 'mb-2 block text-sm font-semibold leading-snug text-ink';
  const content = (
    <>
      {label}
      {optional && <span className="font-normal text-muted"> (facultatif)</span>}
      {hint && <span className="block font-normal text-muted">{hint}</span>}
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
    <p id={id} role="alert" className="mt-2 flex gap-1.5 text-sm font-semibold leading-snug text-danger">
      <Icon name="alert" size={18} className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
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
    <div className="z-10 bg-frame pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 md:sticky md:bottom-0 md:pb-3">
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

/** Bas d'une feuille qu'on enregistre : faire ce que dit le bouton, ou renoncer. */
export function SheetActions({ label, onCancel }: { label: string; onCancel: () => void }) {
  return (
    <div className="mt-6 flex gap-3">
      <button type="submit" className={`${primaryButton} flex-1`}>
        {label}
      </button>
      <button type="button" onClick={onCancel} className={`${secondaryButton} flex-1`}>
        Annuler
      </button>
    </div>
  );
}

/** Rien à montrer : un fait, et une action. */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-card bg-surface px-5 py-5 text-base font-semibold text-ink">
      <div className="max-w-[44ch]">{children}</div>
      {action}
    </div>
  );
}

/** Préférence appliquée tout de suite : toute la ligne se touche. */
export function Switch({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  const id = useId();
  return (
    <label className="flex min-h-12 cursor-pointer items-start justify-between gap-4 py-3 text-base text-ink">
      <span className="min-w-0">
        {label}
        {hint && <span id={id} className="block text-sm text-muted">{hint}</span>}
      </span>
      <span className="relative block h-7 w-12 shrink-0">
        <input
          type="checkbox"
          role="switch"
          aria-label={label}
          aria-describedby={hint ? id : undefined}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute -inset-y-2.5 inset-x-0 z-10 h-12 w-12 cursor-pointer opacity-0"
        />
        <span
          aria-hidden="true"
          className={`flex h-7 w-12 items-center rounded-full border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus-ring ${
            checked ? 'justify-end border-action-primary bg-action-primary px-0.5' : 'border-control bg-surface px-1'
          }`}
        >
          <span className={`flex items-center justify-center rounded-full text-action-primary ${checked ? 'size-5 bg-white' : 'size-4 bg-control'}`}>
            {checked && <Icon name="check" size={14} stroke={3} />}
          </span>
        </span>
      </span>
    </label>
  );
}
