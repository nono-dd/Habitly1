import { useMemo, useState } from 'react';
import { HABIT_TEMPLATES, TEMPLATE_CATEGORIES, type HabitTemplate } from '../../constants/habitTemplates.ts';
import { useAllHabits } from '../../hooks/useHabits.ts';
import { describeFrequency } from '../../lib/frequency.ts';
import { describeTracking } from '../../lib/tracking.ts';
import { tint } from '../../lib/color.ts';
import { Icon } from '../ui/Icon.tsx';
import { onActivateKey } from '../ui/a11y.ts';

interface HabitTemplateGalleryProps {
  /** Modèle choisi : ouvre le formulaire prérempli (rien n'est encore créé). */
  onPick: (template: HabitTemplate) => void;
  /** Ouvre le formulaire vierge. */
  onScratch: () => void;
  onCancel: () => void;
}

/**
 * Galerie de modèles, affichée AVANT le formulaire de création. Aucun modèle
 * n'est obligatoire : « Partir de zéro » mène au formulaire vierge, et un modèle
 * choisi ne fait que préremplir des champs qui restent tous modifiables.
 *
 * Un modèle dont le nom correspond déjà à une habitude existante est marqué
 * « Déjà créée » et non cliquable : sans ça, le geste le plus naturel de la
 * galerie (retaper deux fois le même modèle) crée deux habitudes homonymes dont
 * les séries se calculent séparément — le doublon ne se voit qu'après coup, sur
 * l'accueil. La comparaison est insensible à la casse et aux espaces, mais
 * n'empêche pas de créer volontairement une habitude de ce nom à la main : la
 * garde ne vaut que pour les modèles.
 */
export function HabitTemplateGallery({ onPick, onScratch, onCancel }: HabitTemplateGalleryProps) {
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const habits = useAllHabits();

  /** Noms déjà pris (actives ET archivées : une habitude archivée se restaure,
   *  la recréer produirait le doublon qu'on cherche justement à éviter). */
  const takenNames = useMemo(
    () => new Set((habits ?? []).map((h) => h.name.trim().toLowerCase())),
    [habits],
  );

  const visible = useMemo(
    () =>
      categoryFilter === null
        ? HABIT_TEMPLATES
        : HABIT_TEMPLATES.filter((t) => t.category === categoryFilter),
    [categoryFilter],
  );

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line-soft bg-frame/85 px-3.5 py-4 backdrop-blur-xl">
        <button
          onClick={onCancel}
          aria-label="Retour"
          className="flex h-[38px] w-[38px] items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Icon name="chevronLeft" size={22} stroke={1.8} />
        </button>
        <div className="text-[15px] font-medium text-ink">Nouvelle habitude</div>
        {/* Contrepoids de la même largeur que le bouton retour : sans lui, le
            titre centré par `justify-between` se décale vers la droite. */}
        <span className="h-[38px] w-[38px]" />
      </header>

      <div className="flex flex-col gap-4 px-5 pb-8 pt-[22px]">
        <p className="text-[13px] leading-relaxed text-muted">
          Pars d’un modèle pour aller vite — tout reste modifiable à l’étape suivante.
        </p>

        <button
          onClick={onScratch}
          className="flex items-center gap-3.5 rounded-[18px] border border-dashed border-line bg-surface px-4 py-3.5 text-left hover:border-accent"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent/15 text-accent">
            <Icon name="plus" size={22} stroke={2} />
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-medium text-ink">Partir de zéro</span>
            <span className="mt-0.5 block text-xs text-faint">Formulaire vierge</span>
          </span>
          <Icon name="chevronRight" size={18} stroke={1.8} className="ml-auto shrink-0 text-faint" />
        </button>

        <div className="scrollarea -mx-5 flex gap-1.5 overflow-x-auto px-5">
          <CategoryChip
            label="Tous"
            active={categoryFilter === null}
            onClick={() => setCategoryFilter(null)}
          />
          {TEMPLATE_CATEGORIES.map((c) => (
            <CategoryChip
              key={c}
              label={c}
              active={categoryFilter === c}
              onClick={() => setCategoryFilter(categoryFilter === c ? null : c)}
            />
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((template) => (
            <TemplateCard
              key={template.id}
              template={template}
              taken={takenNames.has(template.name.trim().toLowerCase())}
              onPick={() => onPick(template)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function TemplateCard({
  template,
  taken,
  onPick,
}: {
  template: HabitTemplate;
  /** Une habitude porte déjà ce nom : la carte devient inerte. */
  taken: boolean;
  onPick: () => void;
}) {
  const target = describeTracking(template.tracking);
  const meta = [describeFrequency(template.frequency), target].filter(Boolean).join(' · ');
  /* Les étapes sont listées en toutes lettres : « 3 étapes » dit le compte, pas
     le contenu, alors que c'est exactement ce qui décide d'adopter la routine ou
     non. Tronqué si ça déborde — la ligne du dessus garde le compte exact. */
  const steps =
    template.tracking.type === 'CHECKLIST'
      ? template.tracking.items.map((i) => i.label).join(' · ')
      : null;

  if (taken) {
    return (
      <div
        aria-disabled="true"
        className="flex items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5 opacity-50"
      >
        <IconChip template={template} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-medium text-ink">{template.name}</div>
          <div className="mt-0.5 truncate text-xs text-faint">Déjà créée</div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onPick}
      onKeyDown={onActivateKey(onPick)}
      aria-label={`Utiliser le modèle ${template.name}`}
      className="flex cursor-pointer items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-3.5 transition-colors hover:border-accent"
    >
      <IconChip template={template} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-medium text-ink">{template.name}</div>
        <div className="mt-0.5 truncate text-xs text-faint">{meta}</div>
        {steps && (
          <div className="mt-1 truncate text-[11px] text-faint/80" title={steps}>
            {steps}
          </div>
        )}
      </div>
    </div>
  );
}

function IconChip({ template }: { template: HabitTemplate }) {
  return (
    <span
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px]"
      style={{ background: tint(template.color), color: template.color }}
    >
      <Icon name={template.icon} size={21} />
    </span>
  );
}

function CategoryChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
        active ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink'
      }`}
    >
      {label}
    </button>
  );
}
