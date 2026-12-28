import { trackingOn } from '../lib/versions.ts';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { HabitLog } from '../db/types.ts';
import { dayKey } from '../lib/frequency.ts';
import { checked, correctQuantity, currentTarget, hasProgress, unchecked, withNote } from '../lib/tracking.ts';
import { awardForHabit } from './useBadges.ts';

/**
 * Accès aux check-ins (HabitLog). Un log = un check-in d'une habitude pour un jour.
 * L'unicité (habitId, date) est garantie par l'index composé `[habitId+date]`.
 */

/**
 * Tous les logs (réactif). À RÉSERVER aux écrans qui croisent réellement
 * plusieurs habitudes sur tout l'historique : accueil (les gels de série se
 * construisent sur tout le passé), statistiques, fil d'activité, badges, export.
 *
 * Partout ailleurs, préférer `useLogsOfHabit` ou `useLogsSince` : cf. le coût
 * mesuré ci-dessous. Et si un écran en monte DEUX (c'était le cas de
 * `GoalsScreen` avec sa section Défis), il paie deux fois la même lecture —
 * mieux vaut lire une fois et passer le résultat.
 */
export function useAllLogs(): HabitLog[] | undefined {
  return useLiveQuery(() => db.habitLogs.toArray(), []);
}

/*
 * ── Le coût d'un abonnement, et pourquoi le borner ──
 *
 * `useLiveQuery` REJOUE sa requête à CHAQUE écriture dans la table : un
 * abonnement à toute la table fait donc relire l'historique entier à chaque
 * check-in. Mesuré sur cette base : 14 ms pour 1 000 logs, 74 ms pour 5 000,
 * 372 ms pour 20 000 — un coût qui grandit tout seul avec les années.
 *
 * Mesuré sur 3 600 logs répartis en 3 habitudes :
 *   toute la table            50,9 ms
 *   une seule habitude        26,5 ms   (index `habitId`)
 * L'écart se creuse avec le nombre d'habitudes : une habitude sur dix ne fait
 * lire qu'un dixième des lignes, là où `useAllLogs` en relit toujours cent pour
 * cent.
 *
 * Piste écartée, mesurée : lire les seules clés `[habitId+date]` sans
 * désérialiser les enregistrements ne fait gagner que 16 % (42,8 ms contre
 * 50,9) et coûterait la valeur des habitudes QUANTITY. Pas rentable.
 */

/** Logs d'une seule habitude, via l'index `habitId`. `undefined` en entrée (aucune
 *  habitude liée — cf. un objectif qui n'en suit pas) rend une liste vide sans
 *  toucher la base : l'appelant reste un appel de hook inconditionnel. */
export function useLogsOfHabit(habitId: string | undefined): HabitLog[] | undefined {
  return useLiveQuery(
    () =>
      habitId
        ? db.habitLogs.where('habitId').equals(habitId).toArray()
        : Promise.resolve<HabitLog[]>([]),
    [habitId],
  );
}

/** Logs à partir d'un jour (`yyyy-MM-dd`) inclus, via l'index `date`. */
export function useLogsSince(date: string): HabitLog[] | undefined {
  return useLiveQuery(() => db.habitLogs.where('date').aboveOrEqual(date).toArray(), [date]);
}

/** Regroupe une liste de logs en `habitId` → logs de cette habitude. Trois écrans
 *  reconstruisaient cette même carte à l'identique. */
export function groupLogsByHabit(logs: HabitLog[] | undefined): Map<string, HabitLog[]> {
  const byHabit = new Map<string, HabitLog[]>();
  for (const log of logs ?? []) {
    const arr = byHabit.get(log.habitId);
    if (arr) arr.push(log);
    else byHabit.set(log.habitId, [log]);
  }
  return byHabit;
}

/** Regroupe une liste de logs en `habitId` → (`date` → log). */
export function groupLogDates(logs: HabitLog[]): Map<string, Map<string, HabitLog>> {
  const byHabit = new Map<string, Map<string, HabitLog>>();
  for (const log of logs) {
    let byDate = byHabit.get(log.habitId);
    if (!byDate) {
      byDate = new Map();
      byHabit.set(log.habitId, byDate);
    }
    byDate.set(log.date, log);
  }
  return byHabit;
}

/** Coche ou décoche un jour « fait / pas fait », dans la transaction de l'appelant.
 *  Rend `true` si le jour vient d'être validé. */
export async function setChecked(
  existing: HabitLog | undefined,
  habitId: string,
  date: string,
  done: boolean,
): Promise<boolean> {
  if (done) {
    if (existing && hasProgress(existing)) return false;
    await db.habitLogs.put({
      ...(existing ? checked(existing) : { id: crypto.randomUUID(), habitId, date }),
      createdAt: new Date().toISOString(),
    } as HabitLog);
    return true;
  }
  if (!existing) return false;
  const left = unchecked(existing);
  if (left) await db.habitLogs.put(left);
  else await db.habitLogs.delete(existing.id);
  return false;
}

/**
 * Bascule le check-in d'une habitude pour un jour (validation/annulation en un tap).
 * Crée le log s'il n'existe pas, le supprime sinon ; la note du jour, elle, reste. À la validation, évalue les
 * badges « habitude » (append-only) dans la foulée.
 */
export async function toggleCheckin(habitId: string, date: Date): Promise<void> {
  const key = dayKey(date);
  const added = await db.transaction('rw', [db.habits,db.habitLogs], async () => {
    if(!await db.habits.get(habitId))throw new Error('Habitude supprimée');
    const existing = await db.habitLogs
      .where('[habitId+date]')
      .equals([habitId, key])
      .first();

    return setChecked(existing, habitId, key, !existing || !hasProgress(existing));
  });

  // Les badges ne sont jamais retirés : on n'évalue qu'à la validation.
  if (added) await awardForHabit(habitId);
}

/**
 * Ajoute une valeur au total du jour pour une habitude `QUANTITY` (cumul, pas
 * remplacement — cf. CLAUDE.md). Crée le log du jour s'il n'existe pas encore.
 * Une note fournie remplace la précédente (une seule note par jour, la plus
 * récente fait foi). Réévalue les badges dans la foulée (peut faire franchir
 * l'objectif du jour).
 */
export async function addQuantityValue(habitId:string,date:Date,amount:number,note?:string) {
  await writeQuantity(habitId,date,amount,note);
  await awardForHabit(habitId);
}

export async function writeQuantity(
  habitId: string,
  date: Date,
  amount: number,
  note?: string,
): Promise<void> {
  const key = dayKey(date);
  await db.transaction('rw', [db.habits, db.habitLogs], async () => {
    const habit = await db.habits.get(habitId);
    if(!habit)throw new Error('Habitude supprimée');
    // Cible figée à l'écriture : changer l'objectif plus tard ne doit pas
    // rétroactivement invalider ce jour (cf. `HabitLog.target`).
    const target = habit ? currentTarget(trackingOn(habit, key)) : undefined;
    const existing = await db.habitLogs.where('[habitId+date]').equals([habitId, key]).first();
    const nextValue = (existing?.value ?? 0) + amount;
    if (existing) {
      await db.habitLogs.update(existing.id, {
        value: nextValue,
        createdAt: new Date().toISOString(),
        // La cible du jour reste celle du PREMIER apport : les saisies
        // suivantes cumulent la valeur, elles ne redéfinissent pas la règle.
        ...(existing.target === undefined && target !== undefined ? { target } : {}),
        ...(note !== undefined ? { note } : {}),
      });
    } else {
      await db.habitLogs.add({
        id: crypto.randomUUID(),
        habitId,
        date: key,
        createdAt: new Date().toISOString(),
        value: nextValue,
        ...(target !== undefined ? { target } : {}),
        ...(note !== undefined ? { note } : {}),
      });
    }
  });
}

/**
 * Corrige le total d'un jour : la valeur REMPLACE le cumul (cf. `correctQuantity`),
 * pour rattraper une faute de frappe sans rejouer les ajouts. À zéro, le check-in
 * disparaît, sauf s'il porte une note. Les badges ne sont jamais retirés.
 */
export async function setQuantityValue(
  habitId: string,
  date: Date,
  value: number,
  note?: string,
): Promise<void> {
  const key = dayKey(date);
  await db.transaction('rw', [db.habits, db.habitLogs], async () => {
    const habit = await db.habits.get(habitId);
    if(!habit)throw new Error('Habitude supprimée');
    const existing = await db.habitLogs.where('[habitId+date]').equals([habitId, key]).first();
    const entry =
      note === undefined ? existing : { ...(existing ?? { id: '', habitId, date: key }), note };
    const next = correctQuantity(entry, value, habit && trackingOn(habit, key));
    if (!next) {
      if (existing) await db.habitLogs.delete(existing.id);
      return;
    }
    await db.habitLogs.put({
      ...next,
      id: existing?.id ?? crypto.randomUUID(),
      habitId,
      date: key,
      createdAt: new Date().toISOString(),
    });
  });
  await awardForHabit(habitId);
}

/**
 * Coche / décoche UNE étape d'une habitude `CHECKLIST` pour un jour donné, et
 * crée le check-in du jour au premier clic. No-op si l'habitude n'est pas une
 * checklist — la garde vit ici plutôt que chez l'appelant, cette fonction étant
 * le seul chemin d'écriture des étapes.
 *
 * Le log n'est jamais supprimé quand tout est décoché : il reste à 0/N, comme
 * une habitude chiffrée sans valeur atteinte. Le supprimer emporterait la note
 * du jour, et ferait disparaître du fil d'activité une journée où il s'est bien
 * passé quelque chose.
 */
export async function toggleChecklistItem(
  habitId: string,
  date: Date,
  itemId: string,
): Promise<void> {
  const key = dayKey(date);
  await db.transaction('rw', [db.habits, db.habitLogs], async () => {
    const habit = await db.habits.get(habitId);
    if(!habit)throw new Error('Habitude supprimée');
    const tracking = habit ? trackingOn(habit, key) : undefined;
    if (!tracking || tracking.type !== 'CHECKLIST') return;
    // Une étape supprimée de l'habitude depuis ne doit plus pouvoir être cochée.
    if (!tracking.items.some((i) => i.id === itemId)) return;

    const existing = await db.habitLogs.where('[habitId+date]').equals([habitId, key]).first();
    const current = existing?.checkedItems ?? [];
    const next = current.includes(itemId)
      ? current.filter((i) => i !== itemId)
      : [...current, itemId];

    /* `value` est tenu en miroir du nombre d'étapes cochées, dans la même
       transaction : c'est la SEULE duplication de cette vérité, et elle vit ici,
       au point d'écriture. Le prix est modeste au regard du gain — heatmap,
       stats, anneaux, badges et défis lisent déjà `value` et n'ont pas une ligne
       à changer pour connaître ce nouveau type de suivi. */
    const patch = {
      checkedItems: next,
      value: next.length,
      createdAt: new Date().toISOString(),
    };
    if (existing) {
      await db.habitLogs.update(existing.id, {
        ...patch,
        ...(existing.target === undefined ? { target: tracking.items.length } : {}),
      });
    } else {
      await db.habitLogs.add({
        id: crypto.randomUUID(),
        habitId,
        date: key,
        target: tracking.items.length,
        ...patch,
      });
    }
  });
  await awardForHabit(habitId);
}

/** Ajoute/édite la note d'un jour, fait ou non, sans rien changer à ce qu'il compte
 *  (cf. `withNote`). */
export async function setNote(habitId: string, date: Date, note: string): Promise<void> {
  const key = dayKey(date);
  await db.transaction('rw', [db.habits, db.habitLogs], async () => {
    const existing = await db.habitLogs.where('[habitId+date]').equals([habitId, key]).first();
    const habit = await db.habits.get(habitId);
    if(!habit)throw new Error('Habitude supprimée');
    const next = withNote(existing, note, habit && trackingOn(habit, key));
    if (next) {
      await db.habitLogs.put({
        id: crypto.randomUUID(),
        habitId,
        date: key,
        createdAt: new Date().toISOString(),
        ...next,
      });
    } else if (existing) await db.habitLogs.delete(existing.id);
  });
}
