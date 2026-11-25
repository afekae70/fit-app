/**
 * Pulleys: named cable machines a person defines per exercise, so a set on one machine is only
 * ever compared with sets on the same machine (docs/specs/pulley-tracking.md).
 *
 * Kept on this phone (migration 27), so nothing here writes to the outbox.
 */

import type { SqlExecutor } from './executor.js';
import type { Clock, IdFactory } from './workouts.js';

export type PulleyDifficulty = 'easy' | 'medium' | 'hard';

export interface PulleyRow {
  id: string;
  user_id: string;
  exercise_key: string;
  name: string;
  difficulty: PulleyDifficulty | null;
  order_index: number;
  created_at: string;
  updated_at: string | null;
  deleted_at: string | null;
  remote_updated_at: string | null;
}

const defaultClock: Clock = () => new Date().toISOString();

/** Define a pulley for one exercise, placed after the ones already there. */
export async function createPulley(
  db: SqlExecutor,
  userId: string,
  newId: IdFactory,
  exerciseKey: string,
  pulley: { name: string; difficulty?: PulleyDifficulty | null },
  clock: Clock = defaultClock,
): Promise<PulleyRow> {
  const id = newId();
  const now = clock();
  await db.run(
    `INSERT INTO exercise_pulleys
       (id, user_id, exercise_key, name, difficulty, order_index, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?,
       (SELECT COALESCE(MAX(order_index) + 1, 0) FROM exercise_pulleys
          WHERE user_id = ? AND exercise_key = ?),
       ?, ?)`,
    [id, userId, exerciseKey, pulley.name, pulley.difficulty ?? null, userId, exerciseKey, now, now],
  );
  return (await db.get<PulleyRow>(`SELECT * FROM exercise_pulleys WHERE id = ?`, [id]))!;
}

/**
 * Put one exercise occurrence on a pulley, or on none. The whole occurrence moves: its sets
 * carry no pulley of their own.
 */
export async function assignPulleyToOccurrence(
  db: SqlExecutor,
  sessionExerciseId: string,
  pulleyId: string | null,
): Promise<void> {
  await db.run(`UPDATE session_exercises SET pulley_id = ? WHERE id = ?`, [
    pulleyId,
    sessionExerciseId,
  ]);
}

/** One exercise's pulleys in their order, archived ones left out. */
export async function listActivePulleys(
  db: SqlExecutor,
  userId: string,
  exerciseKey: string,
): Promise<PulleyRow[]> {
  return db.all<PulleyRow>(
    `SELECT * FROM exercise_pulleys
      WHERE user_id = ? AND exercise_key = ? AND deleted_at IS NULL
      ORDER BY order_index`,
    [userId, exerciseKey],
  );
}
