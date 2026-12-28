import { db } from '../db/db.ts';
import { timerState } from '../lib/tracking.ts';

export class SessionConflict extends Error {
  constructor() {
    super('Une autre session est déjà ouverte. Arrête-la avant de commencer.');
  }
}

// Les deux tables partagent la même transaction, y compris entre deux onglets.
export async function beginSession(id: string, privateSpace: boolean, resume: boolean) {
  await db.transaction('rw', [db.habits, db.privateHabits], async () => {
    for (const table of [db.habits, db.privateHabits]) {
      const conflict = await table
        .filter(
          (h) =>
            (table !== (privateSpace ? db.privateHabits : db.habits) || h.id !== id) &&
            timerState(h) !== 'idle',
        )
        .first();
      if (conflict) throw new SessionConflict();
    }
    const start = (h: {
      archived: boolean;
      activeTimerStartedAt: string | null;
      timerAccumulatedMs?: number;
      timerDays?: Record<string, number>;
    }) => {
      if (h.archived) throw new Error('Cette habitude est archivée. Réactive-la avant de démarrer.');
      if (h.activeTimerStartedAt || (resume && h.timerAccumulatedMs === undefined)) return;
      // Une session privée en pause possède une banque chiffrée : ne pas la
      // perdre par un démarrage tardif. Elle se reprend ou s'annule explicitement.
      if (privateSpace && !resume && h.timerAccumulatedMs !== undefined) return;
      h.activeTimerStartedAt = new Date().toISOString();
      if (!resume) {
        delete h.timerAccumulatedMs;
        delete h.timerDays;
      }
    };
    const updated = privateSpace ? await db.privateHabits.update(id, start) : await db.habits.update(id, start);
    if (!updated) throw new Error('Habitude introuvable.');
  });
}
