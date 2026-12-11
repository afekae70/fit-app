/**
 * Rep targets, against real SQLite through the `SqlExecutor` seam.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import type { SqlExecutor } from './executor.js';
import { getRepTargets, liftsReadyForWeight, repTargetFor, setRepTarget } from './repTargets.js';
import { createTestExecutor } from './testUtils.js';
import { addExerciseToSession, addSet, finishSession, markSetDone, startSession } from './workouts.js';

const USER = 'user-1';

let db: SqlExecutor & { close: () => void };
let newId: () => string;
let clock: () => string;

beforeEach(() => {
  db = createTestExecutor();
  let id = 0;
  let tick = 0;
  newId = () => `id-${++id}`;
  clock = () => new Date(Date.UTC(2026, 11, 1, 10, 0, tick++)).toISOString();
});

/** One finished session of one exercise, every set ticked off. */
async function logSession(exerciseKey: string, sets: { weightKg: number; reps: number }[]) {
  const session = await startSession(db, USER, newId, {}, clock);
  const exercise = await addExerciseToSession(db, newId, session, exerciseKey, clock);
  for (const set of sets) await markSetDone(db, await addSet(db, newId, exercise, set, clock), true, clock);
  await finishSession(db, USER, session, {}, clock);
}

describe('rep targets', () => {
  it('stores a default and per-exercise targets, and clears them', async () => {
    expect(await getRepTargets(db, USER)).toEqual({ defaultReps: null, byExercise: {} });

    await setRepTarget(db, USER, null, 12, clock);
    await setRepTarget(db, USER, 'Barbell Bench Press', 8, clock);
    await setRepTarget(db, USER, 'Barbell Bench Press', 10, clock);
    const targets = await getRepTargets(db, USER);
    expect(targets).toEqual({ defaultReps: 12, byExercise: { 'Barbell Bench Press': 10 } });
    expect(repTargetFor(targets, 'Barbell Bench Press')).toBe(10);
    expect(repTargetFor(targets, 'Dumbbell Bench Press')).toBe(12);

    await setRepTarget(db, USER, 'Barbell Bench Press', null, clock);
    expect(await getRepTargets(db, 'someone-else')).toEqual({ defaultReps: null, byExercise: {} });
    expect(await getRepTargets(db, USER)).toEqual({ defaultReps: 12, byExercise: {} });
  });
});

describe('liftsReadyForWeight', () => {
  it('lists a lift once every top set reached its target, and only then', async () => {
    await logSession('Barbell Bench Press', [
      { weightKg: 60, reps: 12 },
      { weightKg: 60, reps: 12 },
    ]);
    await logSession('Dumbbell Bench Press', [
      { weightKg: 20, reps: 12 },
      { weightKg: 20, reps: 10 },
    ]);
    await setRepTarget(db, USER, null, 12, clock);

    expect(await liftsReadyForWeight(db, USER, await getRepTargets(db, USER))).toEqual([
      { exerciseKey: 'Barbell Bench Press', reps: 12, fromKg: 60, toKg: 62.5 },
    ]);

    // Its own lower target makes the second lift ready too.
    await setRepTarget(db, USER, 'Dumbbell Bench Press', 10, clock);
    expect(
      (await liftsReadyForWeight(db, USER, await getRepTargets(db, USER))).map((l) => l.exerciseKey),
    ).toEqual(['Dumbbell Bench Press', 'Barbell Bench Press']);
  });

  it('reads only the last session, and nothing without a target', async () => {
    await logSession('Barbell Bench Press', [{ weightKg: 60, reps: 12 }, { weightKg: 60, reps: 12 }]);
    expect(await liftsReadyForWeight(db, USER, await getRepTargets(db, USER))).toEqual([]);

    await setRepTarget(db, USER, null, 12, clock);
    await logSession('Barbell Bench Press', [{ weightKg: 62.5, reps: 9 }, { weightKg: 62.5, reps: 8 }]);
    expect(await liftsReadyForWeight(db, USER, await getRepTargets(db, USER))).toEqual([]);
  });

  it('leaves out lifts not loaded in kilograms', async () => {
    await logSession('Push-up', [{ weightKg: 10, reps: 20 }, { weightKg: 10, reps: 20 }]);
    await setRepTarget(db, USER, null, 12, clock);
    expect(await liftsReadyForWeight(db, USER, await getRepTargets(db, USER))).toEqual([]);
  });
});
