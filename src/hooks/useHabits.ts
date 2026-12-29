import { linkedHabitId } from '../lib/goals.ts';
import { beginSession } from './timerLock.ts';
import { knownTracking, reviseTracking, trackingOn } from '../lib/versions.ts';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Habit, Pause } from '../db/types.ts';
import { awardForHabit, awardGlobal } from './useBadges.ts';
import { sessionDays, sessionStartDay, sessionValues } from '../lib/session.ts';
import { writeQuantity, setChecked } from './useHabitLogs.ts';
import { isDayComplete, timerElapsedMs, timerState, trackingOf } from '../lib/tracking.ts';
import { nextFrequencyHistory, pausesAfterResuming, targetToFreeze, trackingChanged } from '../lib/habitHistory.ts';
import { sortHabits } from '../lib/habitOrder.ts';
import { addPause, nextDayKey, removePause } from '../lib/pauses.ts';
import { dayKey } from '../lib/frequency.ts';
import { addDays } from 'date-fns';

/**
 * Accès aux habitudes. Toute la persistance des habitudes passe par ici :
 * les composants n'appellent jamais `db` directement (cf. CLAUDE.md).
 */

export type HabitDraft = Omit<
  Habit,
  | 'trackingVersions' | 'archivedFrom' | 'archivePeriods'
  | 'id'
  | 'createdAt'
  | 'archived'
  | 'activeTimerStartedAt'
  | 'timerAccumulatedMs'
  | 'timerDays'
  | 'frequencyHistory'
  | 'pauses'
>;

/** Habitudes actives (non archivées), dans l'ordre manuel (`order`, cf.
 *  lib/habitOrder) avec repli sur la date de création. `archived` n'est pas
 *  indexable (booléen) → filtre côté JS, tri côté JS aussi. */
export function useActiveHabits(): Habit[] | undefined {
  return useLiveQuery(
    async () => sortHabits(await db.habits.filter((h) => !h.archived).toArray()),
    [],
  );
}

/** Une habitude, relue à chaque changement ; `undefined` le temps de la lecture. */
export function useHabit(id: string): Habit | undefined {
  return useLiveQuery(() => db.habits.get(id), [id]);
}

/** Persiste un ordre complet (glisser-déposer) : `order` = position dans `ids`.
 *  Le premier déplacement normalise les habitudes sans rang. */
export async function reorderHabits(ids: string[]): Promise<void> {
  await db.transaction('rw', db.habits, () =>
    Promise.all(ids.map((id, i) => db.habits.update(id, { order: i }))),
  );
}

/** Habitudes archivées. */
export function useArchivedHabits(): Habit[] | undefined {
  return useLiveQuery(
    () => db.habits.orderBy('createdAt').filter((h) => h.archived).toArray(),
    [],
  );
}

/** Toutes les habitudes (actives + archivées), pour résoudre les références
 *  d'historique (ex. fil d'activité). */
export function useAllHabits(): Habit[] | undefined {
  return useLiveQuery(() => db.habits.orderBy('createdAt').toArray(), []);
}

export async function createHabit(draft: HabitDraft): Promise<string> {
  const habit: Habit = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    archived: false,
    activeTimerStartedAt: null,
    ...draft,
    trackingVersions: [{from: dayKey(new Date()), tracking: draft.tracking}],
  };
  await db.habits.add(habit);
  // Badges « globaux » (multi_habit) réévalués après tout changement d'habitudes.
  await awardGlobal();
  return habit.id;
}

/**
 * Modifie une habitude SANS réécrire son passé (cf. lib/habitHistory) : les
 * check-ins gardent la règle sous laquelle ils ont été faits, l'ancienne
 * fréquence reste mémorisée pour les jours qu'elle couvrait. Renvoie l'habitude
 * telle qu'enregistrée, à afficher sans attendre la relecture.
 */
export async function updateHabit(
  id: string,
  changes: Partial<HabitDraft>,
): Promise<Habit | undefined> {
  return db.transaction('rw', [db.habits, db.habitLogs], async () => {
    const before = await db.habits.get(id);
    if (!before) return undefined;
    const tracking = trackingOf(before);
    if (trackingChanged(tracking, changes.tracking)) {
      await db.habitLogs
        .where('habitId')
        .equals(id)
        .modify((log) => {
          const known = knownTracking(before,log.date);
          if (!known && log.target === undefined && log.value !== undefined) {
            log.legacyComplete ??= isDayComplete(before,log);
            return;
          }
          const target = targetToFreeze(log, known ?? tracking);
          if (target !== undefined) log.target = target;
        });
    }
    const today = dayKey(new Date());
    const recorded = await db.habitLogs.where('[habitId+date]').equals([id, today]).count();
    const frequencyHistory = nextFrequencyHistory(before, changes.frequency, addDays(new Date(), recorded ? 1 : 0));
    const pauses = 'endDate' in changes ? pausesAfterResuming(before, changes.endDate, new Date()) : undefined;
    await db.habits.update(id, {
      ...changes,
      ...reviseTracking(before, changes.tracking, today, !!recorded),
      ...(frequencyHistory ? { frequencyHistory } : {}),
      ...(pauses ? { pauses } : {}),
    });
    return db.habits.get(id);
  });
}

async function changePauses(id: string, change: (pauses: Pause[] | undefined) => Pause[]): Promise<void> {
  await db.habits
    .where('id')
    .equals(id)
    .modify((h) => {
      h.pauses = change(h.pauses);
    });
}

/** Met en pause dès aujourd'hui, pour `days` jours ou sans date de fin (`null`).
 *  Remplace la pause en cours : « deux semaines » se compte à partir d'aujourd'hui. */
export async function pauseHabit(id: string, days: number | null): Promise<void> {
  const today = new Date();
  const from = dayKey(today);
  const until = days === null ? undefined : dayKey(addDays(today, days));
  await changePauses(id, (p) => addPause(removePause(p, from), from, until));
}

/** Reprend aujourd'hui ; les jours déjà passés en pause le restent. */
export async function resumeHabit(id: string): Promise<void> {
  await changePauses(id, (p) => removePause(p, dayKey(new Date())));
}

/** Ce qu'on décide d'un jour : fait, passé (n'ajoute rien, ne casse rien), ou ni
 *  l'un ni l'autre. */
export type DayChoice = 'done' | 'skipped' | 'open';

/**
 * Applique ce choix à un jour. `done` ne vaut que pour « fait / pas fait », les
 * autres suivis se saisissent ; passer un jour ne leur retire jamais ce qui a déjà
 * été noté. La note du jour survit à tous ces choix.
 */
export async function setDay(id: string, date: Date, choice: DayChoice): Promise<void> {
  const key = dayKey(date);
  const added = await db.transaction('rw', [db.habits, db.habitLogs], async () => {
    const habit = await db.habits.get(id);
    if (!habit) return false;
    const until = nextDayKey(key);
    await changePauses(id, (p) =>
      choice === 'skipped' ? addPause(p, key, until) : removePause(p, key, until),
    );
    if (trackingOf(habit).type !== 'BOOLEAN') return false;

    const existing = await db.habitLogs.where('[habitId+date]').equals([id, key]).first();
    return setChecked(existing, id, key, choice === 'done');
  });
  // Comme pour un check-in, les badges ne s'évaluent qu'à la validation. Passer un
  // jour peut aussi rallonger une série : elle sera jugée au prochain check-in.
  if (added) await awardForHabit(id);
}

export async function archiveHabit(id: string): Promise<void> {
  await db.habits.update(id, h => {
    if (timerState(h) !== 'idle') throw new Error('Arrête ou annule le chronomètre avant d’archiver cette habitude.');
    if (!h.archived) h.archivedFrom = dayKey(new Date());
    h.archived = true;
  });
  await awardGlobal();
}

export async function unarchiveHabit(id: string): Promise<void> {
  await db.habits.update(id, h => {
    const key = dayKey(new Date());
    if (h.archivedFrom && h.archivedFrom < key) h.archivePeriods = addPause(h.archivePeriods, h.archivedFrom, key);
    delete h.archivedFrom;
    h.archived = false;
  });
  await awardGlobal();
}

/** Suppression explicite P-04. Les copies historiques restent restaurables. */
export async function deleteHabit(id: string): Promise<void> {
  await db.transaction('rw', [db.habits, db.habitLogs, db.earnedBadges, db.challenges, db.goals], async () => {
    const goals = await db.goals.filter(g => linkedHabitId(g) === id).toArray();
    for (const goal of goals) {
      const tracking = {...goal.tracking};
      if (tracking.type !== 'MILESTONES') delete tracking.habitId;
      if (tracking.type === 'QUANTITATIVE') delete tracking.habitUnit;
      await db.goals.update(goal.id, { tracking, sourceRemoved: true });
    }
    await db.habitLogs.where('habitId').equals(id).delete();
    await db.earnedBadges.where('habitId').equals(id).delete();
    await db.challenges.where('habitId').equals(id).delete();
    await db.habits.delete(id);
  });
}


/** Démarre à zéro le chronomètre d'une habitude `QUANTITY` en mode `timer` :
 *  toute banque d'une session précédente est effacée, sans quoi « Démarrer »
 *  repartirait du temps d'hier. */
export async function startTimer(habitId: string): Promise<void> {
  await beginSession(habitId,false,false);
}

/**
 * Met le chronomètre en pause : le segment en cours est versé à la banque et
 * `activeTimerStartedAt` repasse à `null`. Le temps déjà couru est donc figé —
 * il ne dépend plus de l'horloge, et la pause survit à la fermeture de l'onglet.
 * No-op si rien ne tourne (deux clics rapides sur « Pause »).
 */
export async function pauseTimer(habitId: string): Promise<void> {
  await db.habits.update(habitId,h=>{
    if(!h.activeTimerStartedAt) return;
    const now=new Date();
    h.timerDays=sessionDays(h,now);
    h.timerAccumulatedMs=timerElapsedMs(h,now);
    h.activeTimerStartedAt=null;
  });
}

/** Reprend après une pause : un nouveau segment démarre, la banque est
 *  conservée. No-op si le chrono tourne déjà. */
export async function resumeTimer(habitId: string): Promise<void> {
  await beginSession(habitId,false,true);
}

/** Annule le chronomètre sans enregistrer de valeur — y compris en pause, où il
 *  reste du temps en banque à jeter. */
export async function cancelTimer(habitId: string): Promise<void> {
  await db.habits.update(habitId, (h) => {
    h.activeTimerStartedAt = null;
    delete h.timerDays;
    delete h.timerAccumulatedMs;
  });
}

/** Journal et arrêt partagent la transaction, même en cas de double appui. */
export async function stopTimer(habitId: string, note?: string): Promise<void> {
  const saved = await db.transaction('rw',[db.habits,db.habitLogs],async()=>{
    const habit = await db.habits.get(habitId);
    if (!habit || timerState(habit) === 'idle') return false;
    const now = new Date();
    const day = sessionStartDay(habit) ?? dayKey(now);
    const before = await db.habitLogs.where('[habitId+date]').equals([habitId, day]).first();
    const rows = sessionValues(habit,trackingOn(habit,day),now,before?.value);
    for (const {at,value} of rows) await writeQuantity(habitId,at,value,note);
    await cancelTimer(habitId);
    return rows.length>0;
  });
  if(saved) await awardForHabit(habitId);
}
