import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.ts';
import type { Challenge } from '../db/types.ts';

/**
 * Accès aux défis mensuels. Toute la persistance passe par ici (cf. CLAUDE.md) ;
 * la progression/le statut se calculent via lib/challenges (pur).
 */

export type ChallengeDraft = Omit<Challenge, 'id' | 'createdAt'>;

/** Tous les défis (le tri d'affichage vit dans lib/challenges.sortChallenges). */
export function useAllChallenges(): Challenge[] | undefined {
  return useLiveQuery(() => db.challenges.toArray(), []);
}

export async function createChallenge(draft: ChallengeDraft): Promise<string> {
  const challenge: Challenge = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    ...draft,
  };
  await db.transaction('rw', [db.habits, db.challenges], async () => {
    if (!await db.habits.get(draft.habitId)) throw new Error('Habitude supprimée.');
    await db.challenges.add(challenge);
  });
  return challenge.id;
}

export async function deleteChallenge(id: string): Promise<void> {
  await db.challenges.delete(id);
}
