/**
 * Pulleys: named cable machines a person defines per exercise, so a set on one machine is only
 * ever compared with sets on the same machine (docs/specs/pulley-tracking.md).
 *
 * Kept on this phone (migration 27), so nothing here writes to the outbox.
 */

import type { SqlExecutor } from './executor.js';
import type { SessionType } from './sessionType.js';
import { addOpeningSets, listSets, removeSet, type Clock, type IdFactory } from './workouts.js';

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

/** A pulley's best working set. */
export type PulleyBest = { weight_kg: number; reps: number };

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

/**
 * After a pulley pick: give an occurrence nobody has started the opening rows that pulley had
 * last time, by clearing its blank rows and running `addOpeningSets` again. Returns whether it
 * did.
 */
export async function reshapeOpeningSetsForPulley(
  db: SqlExecutor,
  userId: string,
  newId: IdFactory,
  sessionExerciseId: string,
  pulleyId: string | null,
  sameType: SessionType | null,
  clock: Clock = defaultClock,
): Promise<boolean> {
  const occurrence = await db.get<{ session_id: string; exercise_key: string }>(
    `SELECT session_id, exercise_key FROM session_exercises WHERE id = ?`,
    [sessionExerciseId],
  );
  const sets = await listSets(db, sessionExerciseId);
  const touched = sets.some(
    (set) =>
      set.done_at !== null ||
      set.weight_kg !== null ||
      set.reps !== null ||
      set.duration_seconds !== null ||
      set.distance_m !== null ||
      set.rpe !== null ||
      set.to_failure === 1,
  );
  if (!occurrence || touched) return false;
  for (const set of sets) await removeSet(db, set.id, clock);
  await addOpeningSets(
    db,
    userId,
    newId,
    occurrence.session_id,
    sessionExerciseId,
    occurrence.exercise_key,
    // The current working rows stand in for the plan's target, so a reshape never drops planned sets.
    { sameType, pulleyId, targetSets: sets.filter((set) => !set.is_warmup).length },
    clock,
  );
  return true;
}

/**
 * The pulleys made under any of these exercises, archived ones left out: easy, medium, hard,
 * then unlabelled, each group oldest first. Given a whole pool (`workout/pulleyGroups.ts`), it is
 * the list every exercise in that pool offers; a pulley keeps the exercise it was made under only
 * as a record of where it came from.
 */
export async function listActivePulleys(
  db: SqlExecutor,
  userId: string,
  exerciseKeys: readonly string[],
): Promise<PulleyRow[]> {
  if (exerciseKeys.length === 0) return [];
  return db.all<PulleyRow>(
    `SELECT * FROM exercise_pulleys
      WHERE user_id = ? AND deleted_at IS NULL
        AND exercise_key IN (${exerciseKeys.map(() => '?').join(', ')})
      ORDER BY CASE difficulty WHEN 'easy' THEN 0 WHEN 'medium' THEN 1 WHEN 'hard' THEN 2 ELSE 3 END,
               created_at, order_index`,
    [userId, ...exerciseKeys],
  );
}

/** The names of these pulleys by id, archived ones included: a past workout still names its pulley. */
export async function pulleyNamesById(
  db: SqlExecutor,
  ids: string[],
): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const rows = await db.all<{ id: string; name: string }>(
    `SELECT id, name FROM exercise_pulleys WHERE id IN (${ids.map(() => '?').join(', ')})`,
    ids,
  );
  return Object.fromEntries(rows.map((row) => [row.id, row.name]));
}

/** Change one column of a pulley and hand the row back. `column` is never user input. */
async function updatePulley(
  db: SqlExecutor,
  pulleyId: string,
  column: 'name' | 'difficulty' | 'deleted_at',
  value: string | null,
  now: string,
): Promise<PulleyRow> {
  await db.run(`UPDATE exercise_pulleys SET ${column} = ?, updated_at = ? WHERE id = ?`, [
    value,
    now,
    pulleyId,
  ]);
  return (await db.get<PulleyRow>(`SELECT * FROM exercise_pulleys WHERE id = ?`, [pulleyId]))!;
}

/** Relabel a pulley. Its id, and so every set already logged on it, stays. */
export function renamePulley(
  db: SqlExecutor,
  pulleyId: string,
  name: string,
  clock: Clock = defaultClock,
): Promise<PulleyRow> {
  return updatePulley(db, pulleyId, 'name', name, clock());
}

/** Set a pulley's difficulty label, or clear it with null. */
export function setPulleyDifficulty(
  db: SqlExecutor,
  pulleyId: string,
  difficulty: PulleyDifficulty | null,
  clock: Clock = defaultClock,
): Promise<PulleyRow> {
  return updatePulley(db, pulleyId, 'difficulty', difficulty, clock());
}

/**
 * Stop offering a pulley. A soft delete: the row stays, so occurrences already on it keep
 * their pulley_id and their history.
 */
export async function archivePulley(
  db: SqlExecutor,
  pulleyId: string,
  clock: Clock = defaultClock,
): Promise<PulleyRow> {
  const now = clock();
  return updatePulley(db, pulleyId, 'deleted_at', now, now);
}

/**
 * The best working set ever logged on each of an exercise's pulleys, keyed by pulley id: the
 * heaviest, reps breaking a tie, warm-ups left out — `getPreviousBest`'s rule, per pulley.
 * Untagged sets and pulleys with nothing logged have no entry. Shown side by side as they are,
 * never converted between pulleys.
 */
export async function bestSetPerPulley(
  db: SqlExecutor,
  userId: string,
  exerciseKey: string,
): Promise<Record<string, PulleyBest>> {
  const rows = await db.all<PulleyBest & { pulley_id: string }>(
    `SELECT pulley_id, weight_kg, reps FROM (
       SELECT se.pulley_id, s.weight_kg, s.reps,
              ROW_NUMBER() OVER (
                PARTITION BY se.pulley_id ORDER BY s.weight_kg DESC, s.reps DESC
              ) AS rank
         FROM sets s
         JOIN session_exercises se ON se.id = s.session_exercise_id AND se.deleted_at IS NULL
         JOIN workout_sessions ws  ON ws.id = se.session_id AND ws.deleted_at IS NULL
        WHERE ws.user_id = ?
          AND se.exercise_key = ?
          AND se.pulley_id IS NOT NULL
          AND s.is_warmup = 0
          AND s.deleted_at IS NULL
          AND s.weight_kg IS NOT NULL
          AND s.reps IS NOT NULL
     ) WHERE rank = 1`,
    [userId, exerciseKey],
  );
  return Object.fromEntries(
    rows.map((row) => [row.pulley_id, { weight_kg: row.weight_kg, reps: row.reps }]),
  );
}
