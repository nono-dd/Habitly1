import { useLinkedGoals } from '../../hooks/useGoals.ts';
import type { Habit } from '../../db/types.ts';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

type Props={habit:Habit;privateSpace?:boolean;onConfirm:()=>void|Promise<void>;onCancel:()=>void};
const copies='Les anciennes sauvegardes peuvent encore contenir ces données.';
export function DeleteHabitDialog(props:Props){
  if(props.privateSpace)return <ConfirmDialog title={`Supprimer « ${props.habit.name} » ?`}
    message={`Ses réalisations et notes propres seront supprimées. Les notes indépendantes du journal seront conservées sans lien. ${copies} Tu peux aussi archiver l’habitude.`}
    confirmLabel="Supprimer" destructive onConfirm={props.onConfirm} onCancel={props.onCancel}/>;
  return <PublicDelete {...props}/>;
}
function PublicDelete({habit,onConfirm,onCancel}:Props){
  const goals=useLinkedGoals(habit.id);
  const effects=goals===undefined?' Vérification des objectifs liés en cours…':goals.length?` Objectifs concernés (${goals.length}) : ${goals.map(g=>g.title).join(', ')}. Ils seront conservés et recalculés sans cette habitude.`:' Les objectifs seront conservés.';
  return <ConfirmDialog title={`Supprimer « ${habit.name} » ?`}
    message={`Ses réalisations, notes, défis et badges propres seront effacés. ${effects} ${copies} Tu peux aussi archiver l’habitude.`}
    confirmLabel="Supprimer" destructive confirmDisabled={goals===undefined} onConfirm={onConfirm} onCancel={onCancel}/>;
}
