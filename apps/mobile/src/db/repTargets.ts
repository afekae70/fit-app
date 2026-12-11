/**
 * Rep targets: the number of reps at which a lift is ready for more weight.
 *
 * The person sets one number for every exercise and, where an exercise should differ, its own.
 * A lift is ready when every working set at last session's top weight reached that number. That
 * is `suggestProgression`'s rule for a plan's rep range, fed the target as the top of the range,
 * so the Progress card and the workout screen cannot disagree about what "ready" means.
 *
 * Kept on this phone (migration 28), so nothing here writes to the outbox.
 */

import { suggestProgression } from '@fit/shared/calculations';
import { EXERCISE_BY_KEY } from '@fit/shared/catalog';

import type { SqlExecutor } from './executor.js';
import { listExerciseSessions, listTrainedExercises } from './progression.js';
import type { Clock } from './workouts.js';

/** The row of the number every exercise without its own uses. Never a catalogue key. */
const DEFAULT_KEY = '*';

export interface RepTargets {
  /** The target of every exercise without its own; null when not set. */
  defaultReps: number | null;
  byExercise: Record<string, number>;
}

export async function getRepTargets(db: SqlExecutor, userId: string): Promise<RepTargets> {
  const rows = await db.all<{ exercise_key: string; reps: number }>(
    `SELECT exercise_key, reps FROM rep_targets WHERE user_id = ?`,
    [userId],
  );
  return {
    defaultReps: rows.find((row) => row.exercise_key === DEFAULT_KEY)?.reps ?? null,
    byExercise: Object.fromEntries(
      rows.filter((row) => row.exercise_key !== DEFAULT_KEY).map((row) => [row.exercise_key, row.reps]),
    ),
  };
}

/** The target that applies to one exercise: its own, else the default, else none. */
export function repTargetFor(targets: RepTargets, exerciseKey: string): number | null {
  return targets.byExercise[exerciseKey] ?? targets.defaultReps;
}

/** Set the default (`exerciseKey` null) or one exercise's own target. `reps` null clears it. */
export async function setRepTarget(
  db: SqlExecutor,
  userId: string,
  exerciseKey: string | null,
  reps: number | null,
  clock: Clock = () => new Date().toISOString(),
): Promise<void> {
  const key = exerciseKey ?? DEFAULT_KEY;
  if (reps === null) {
    await db.run(`DELETE FROM rep_targets WHERE user_id = ? AND exercise_key = ?`, [userId, key]);
    return;
  }
  await db.run(
    `INSERT INTO rep_targets (user_id, exercise_key, reps, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (user_id, exercise_key) DO UPDATE
       SET reps = excluded.reps, updated_at = excluded.updated_at`,
    [userId, key, reps, clock()],
  );
}

/** A lift whose last session reached its target: what it was done at, and what to go to. */
export interface ReadyLift {
  exerciseKey: string;
  reps: number;
  fromKg: number;
  toKg: number;
}

/** Every trained exercise whose last session reached its rep target, most recently done first. */
export async function liftsReadyForWeight(
  db: SqlExecutor,
  userId: string,
  targets: RepTargets,
): Promise<ReadyLift[]> {
  if (targets.defaultReps === null && Object.keys(targets.byExercise).length === 0) return [];

  const ready: ReadyLift[] = [];
  // shortcut: one query per trained exercise (at most 60, local SQLite); one windowed query if it shows up slow.
  for (const { exercise_key: key } of await listTrainedExercises(db, userId)) {
    const target = repTargetFor(targets, key);
    const seed = EXERCISE_BY_KEY.get(key);
    if (target === null || !seed) continue;
    const [last] = await listExerciseSessions(db, userId, key, 1);
    if (!last) continue;
    const advice = suggestProgression({
      lastSets: last.sets,
      repsMax: target,
      movementPattern: seed.movementPattern,
      loadType: seed.loadType,
    });
    if (advice?.kind === 'add_weight') {
      ready.push({ exerciseKey: key, reps: target, fromKg: advice.fromKg, toKg: advice.weightKg });
    }
  }
  return ready;
}
