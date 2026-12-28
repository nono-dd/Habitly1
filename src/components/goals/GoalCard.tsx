import type { ReactNode } from 'react';
import { format, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';
import type { Goal } from '../../db/types.ts';
import { dayKey } from '../../lib/frequency.ts';
import { goalSummary, type GoalProgressContext } from '../../lib/goals.ts';
import { Icon, type IconName } from '../ui/Icon.tsx';
import { Marches, stepFills } from '../ui/Marches.tsx';

export const longDate = (day: string) => format(parseISO(day), 'd MMMM yyyy', { locale: fr }).replace(/^1 /, '1er ');

/** L'état d'un objectif, avec son mot, son icône et sa date. */
function goalState(goal: Goal, today: string, reached: boolean): { icon: IconName; label: string; when: string; ok?: boolean } {
  if (goal.status !== 'active') {
    const result = goal.status === 'completed' ? 'terminé' : 'arrêté';
    return { icon: 'flag', label: 'Clôturé', when: goal.closedOn ? `Le ${longDate(goal.closedOn)}, ${result}` : result[0]!.toUpperCase() + result.slice(1) };
  }
  if (goal.startDate > today) return { icon: 'calendar', label: 'Programmé', when: `Commence le ${longDate(goal.startDate)}` };
  const when = `${goal.targetDate < today ? 'Échéance passée, le' : 'Jusqu’au'} ${longDate(goal.targetDate)}`;
  return reached ? { icon: 'check', label: 'Cible atteinte', when, ok: true } : { icon: 'play', label: 'En cours', when };
}

/**
 * Carte d'un objectif : où tu en es, avec tes vraies valeurs.
 * `petit` dans les listes, `grand` en tête de la fiche, sans taille sur l'accueil.
 */
export function GoalCard({
  goal,
  context,
  size,
  footer = size === 'grand',
  onOpen,
  children,
}: {
  goal: Goal;
  context: GoalProgressContext;
  size?: 'petit' | 'grand';
  /** État et échéance, sous la valeur. */
  footer?: boolean;
  onOpen?: () => void;
  /** Posé par-dessus la carte (cf. GoalReached). */
  children?: ReactNode;
}) {
  const { value, caption, ratio, steps, reached, left } = goalSummary(goal, context);
  const state = goalState(goal, dayKey(context.today), reached);
  const long = value.length > 5;
  // Rien à mesurer avant le premier jour : la liste ne donne que la date.
  const bare = size === 'petit' && state.label === 'Programmé';
  const body = (
    <>
      {size === 'grand' ? (
        <h1 className="titre break-words text-2xl leading-[1.15] max-[359px]:text-[21px]">{goal.title}</h1>
      ) : (
        <span className="bh">
          <span className="bn">{goal.title}</span>
          {onOpen && <Icon name="chevronRight" size={20} />}
        </span>
      )}
      <span className="bc">
        <span className="bv">
          {size === 'petit' ? (
            <>
              {!bare && (
                <span className="bl">
                  <span className="bg">{value}</span>
                  <span className="bs">{caption}</span>
                </span>
              )}
              <span className="bs">{state.when}</span>
            </>
          ) : (
            <>
              <span className={`bg ${long ? 'moyen' : ''}`}>{value}</span>
              <span className="bs">{caption}</span>
            </>
          )}
        </span>
        {steps > 0 && !bare && <Marches climb reached={reached} fills={stepFills(ratio, steps)} />}
      </span>
      {size === 'grand' && left && <span className="bs -mt-3">{left}</span>}
      {footer && (
        <span className="bf">
          <span className={`jt ${state.ok ? 'ok' : ''}`}>
            <Icon name={state.icon} size={16} />
            {state.label}
          </span>
          {state.when}
        </span>
      )}
    </>
  );
  const className = `but ${size ?? ''}`;
  return onOpen ? (
    <button type="button" className={className} onClick={onOpen}>
      {body}
    </button>
  ) : (
    <div className={className}>
      {body}
      {children}
    </div>
  );
}
