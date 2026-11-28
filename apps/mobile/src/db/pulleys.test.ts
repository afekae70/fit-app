/**
 * Pulley definitions, against real SQLite through the `SqlExecutor` seam.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import type { SqlExecutor } from './executor.js';
import {
  archivePulley,
  assignPulleyToOccurrence,
  bestSetPerPulley,
  createPulley,
  listActivePulleys,
  pulleyNamesById,
  renamePulley,
  reshapeOpeningSetsForPulley,
  setPulleyDifficulty,
} from './pulleys.js';
import { createTestExecutor } from './testUtils.js';
import { getSessionType } from './sessionType.js';
import {
  addExerciseToSession,
  addOpeningSets,
  addSet,
  finishSession,
  getPreviousSessionSets,
  listSessionExercises,
  listSets,
  markSetDone,
  renameSession,
  repeatSession,
  startSession,
  swapSessionExercise,
  updateSet,
} from './workouts.js';

const USER = 'user-1';

let db: SqlExecutor & { close: () => void };
let newId: () => string;
let clock: () => string;

beforeEach(() => {
  db = createTestExecutor();
  let id = 0;
  let tick = 0;
  newId = () => `id-${++id}`;
  clock = () => new Date(Date.UTC(2026, 10, 25, 10, 0, tick++)).toISOString();
});

describe('pulley definitions', () => {
  it('stores a pulley and hands it back', async () => {
    const pulley = await createPulley(
      db,
      USER,
      newId,
      'Cable Fly',
      { name: 'Gym A left', difficulty: 'hard' },
      clock,
    );
    expect(pulley).toEqual({
      id: 'id-1',
      user_id: USER,
      exercise_key: 'Cable Fly',
      name: 'Gym A left',
      difficulty: 'hard',
      order_index: 0,
      created_at: '2026-11-25T10:00:00.000Z',
      updated_at: '2026-11-25T10:00:00.000Z',
      deleted_at: null,
      remote_updated_at: null,
    });
  });

  it('takes a name alone, with no difficulty', async () => {
    const pulley = await createPulley(db, USER, newId, 'Cable Fly', { name: 'Home' }, clock);
    expect(pulley.difficulty).toBeNull();
  });

  it('lists one exercise’s pulleys in the order they were made, and only that user’s', async () => {
    await createPulley(db, USER, newId, 'Cable Fly', { name: 'A' }, clock);
    await createPulley(db, USER, newId, 'Lat Pulldown', { name: 'Other exercise' }, clock);
    await createPulley(db, 'user-2', newId, 'Cable Fly', { name: 'Other user' }, clock);
    await createPulley(db, USER, newId, 'Cable Fly', { name: 'B' }, clock);

    const listed = await listActivePulleys(db, USER, ['Cable Fly']);
    expect(listed.map((p) => [p.name, p.order_index])).toEqual([
      ['A', 0],
      ['B', 1],
    ]);
  });

  it('lists easy, medium, hard, then unlabelled, in creation order within each', async () => {
    for (const [name, difficulty] of [
      ['None 1', null],
      ['Hard', 'hard'],
      ['Easy 1', 'easy'],
      ['Medium', 'medium'],
      ['None 2', null],
      ['Easy 2', 'easy'],
    ] as const) {
      await createPulley(db, USER, newId, 'Cable Fly', { name, difficulty }, clock);
    }

    expect((await listActivePulleys(db, USER, ['Cable Fly'])).map((p) => p.name)).toEqual([
      'Easy 1',
      'Easy 2',
      'Medium',
      'Hard',
      'None 1',
      'None 2',
    ]);
  });

  it('leaves archived pulleys out', async () => {
    const gone = await createPulley(db, USER, newId, 'Cable Fly', { name: 'Gone' }, clock);
    await createPulley(db, USER, newId, 'Cable Fly', { name: 'Kept' }, clock);
    await db.run(`UPDATE exercise_pulleys SET deleted_at = ? WHERE id = ?`, [clock(), gone.id]);

    expect((await listActivePulleys(db, USER, ['Cable Fly'])).map((p) => p.name)).toEqual(['Kept']);
  });

  it('is empty for an exercise with no pulleys', async () => {
    expect(await listActivePulleys(db, USER, ['Cable Fly'])).toEqual([]);
  });
});

describe('the pulley an exercise was done on', () => {
  it('is set on an occurrence, read back, changed and cleared', async () => {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    const a = await createPulley(db, USER, newId, 'Cable Fly', { name: 'A' }, clock);
    const b = await createPulley(db, USER, newId, 'Cable Fly', { name: 'B' }, clock);
    const pulleyOf = async () => (await listSessionExercises(db, sessionId))[0]!.pulley_id;

    expect(await pulleyOf()).toBeNull();
    await assignPulleyToOccurrence(db, exerciseId, a.id);
    expect(await pulleyOf()).toBe(a.id);
    await assignPulleyToOccurrence(db, exerciseId, b.id);
    expect(await pulleyOf()).toBe(b.id);
    await assignPulleyToOccurrence(db, exerciseId, null);
    expect(await pulleyOf()).toBeNull();
  });
});

describe('last time, on the same pulley', () => {
  /** A finished workout with one card of Cable Fly per entry: `[pulleyId, weightKg]`. */
  async function trained(...cards: [string | null, number][]) {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    for (const [pulleyId, weightKg] of cards) {
      const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
      await assignPulleyToOccurrence(db, exerciseId, pulleyId);
      await addSet(db, newId, exerciseId, { weightKg, reps: 10 }, clock);
    }
    await finishSession(db, USER, sessionId, {}, clock);
    return sessionId;
  }

  const previous = async (pulleyId: string | null, exclude?: string) =>
    (await getPreviousSessionSets(db, USER, 'Cable Fly', exclude, null, pulleyId)).map(
      (set) => set.weight_kg,
    );

  it('draws only from the same pulley, and the no-pulley bucket only from untagged rows', async () => {
    await trained([null, 10]); // before pulleys existed
    await trained(['A', 20]);
    await trained(['B', 30]);

    expect(await previous('A')).toEqual([20]);
    expect(await previous('B')).toEqual([30]);
    expect(await previous(null)).toEqual([10]);
  });

  it('starts a new pulley clean', async () => {
    await trained([null, 10]);
    await trained(['A', 20]);
    expect(await previous('C')).toEqual([]);
  });

  it('takes only the matching card from a workout that had the exercise on two pulleys', async () => {
    await trained(['A', 20], ['B', 30]);
    expect(await previous('A')).toEqual([20]);
    expect(await previous('B')).toEqual([30]);
  });

  it('behaves as before when no pulley is passed', async () => {
    await trained([null, 10]);
    await trained(['A', 20]);
    expect(
      (await getPreviousSessionSets(db, USER, 'Cable Fly')).map((set) => set.weight_kg),
    ).toEqual([10]);
  });
});

describe('opening sets, on the same pulley in the same kind of workout', () => {
  /** A finished workout called `name` with one Cable Fly card on `pulleyId`, `warmups` + 1 work set. */
  async function trained(name: string, pulleyId: string | null, warmups: number) {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    await renameSession(db, USER, sessionId, name, clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    await assignPulleyToOccurrence(db, exerciseId, pulleyId);
    for (let i = 0; i < warmups; i++) {
      await addSet(db, newId, exerciseId, { weightKg: 5, reps: 10, isWarmup: true }, clock);
    }
    await addSet(db, newId, exerciseId, { weightKg: 20, reps: 10 }, clock);
    await finishSession(db, USER, sessionId, {}, clock);
  }

  /** The rows a new `name` workout opens with for Cable Fly on `pulleyId`: u = warm-up, w = work. */
  async function opening(name: string, pulleyId: string | null) {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    await renameSession(db, USER, sessionId, name, clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    const sameType = await getSessionType(db, sessionId);
    await addOpeningSets(
      db,
      USER,
      newId,
      sessionId,
      exerciseId,
      'Cable Fly',
      { sameType, pulleyId },
      clock,
    );
    return (await listSets(db, exerciseId)).map((set) => (set.is_warmup ? 'u' : 'w')).join('');
  }

  it('mirrors the same pulley in the same workout, not another pulley or another workout', async () => {
    await trained('Push', 'A', 1);
    await trained('Push', 'B', 2);
    await trained('Pull', 'A', 3);
    await trained('Push', null, 4);

    expect(await opening('Push', 'A')).toBe('uw');
    expect(await opening('Push', 'B')).toBe('uuw');
    expect(await opening('Pull', 'A')).toBe('uuuw');
    expect(await opening('Push', null)).toBe('uuuuw');
  });

  it('opens a new pulley with a single blank set', async () => {
    await trained('Push', 'A', 2);
    expect(await opening('Push', 'C')).toBe('w');
  });
});

describe('picking a pulley for an untouched exercise reshapes its rows', () => {
  /** A finished Push workout with one Cable Fly card on `pulleyId`: `warmups` + 1 work set. */
  async function trained(pulleyId: string | null, warmups: number) {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    await renameSession(db, USER, sessionId, 'Push', clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    await assignPulleyToOccurrence(db, exerciseId, pulleyId);
    for (let i = 0; i < warmups; i++) {
      await addSet(db, newId, exerciseId, { weightKg: 5, reps: 10, isWarmup: true }, clock);
    }
    await addSet(db, newId, exerciseId, { weightKg: 20, reps: 10 }, clock);
    await finishSession(db, USER, sessionId, {}, clock);
  }

  /** A new Push workout with Cable Fly opened on no pulley; returns its ids and type. */
  async function opened() {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    await renameSession(db, USER, sessionId, 'Push', clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    const sameType = await getSessionType(db, sessionId);
    await addOpeningSets(db, USER, newId, sessionId, exerciseId, 'Cable Fly', { sameType }, clock);
    return { exerciseId, sameType };
  }

  const shape = async (exerciseId: string) =>
    (await listSets(db, exerciseId)).map((set) => (set.is_warmup ? 'u' : 'w')).join('');

  it('replaces blank rows with the ones that pulley had last time', async () => {
    await trained(null, 0);
    await trained('A', 2);
    const { exerciseId, sameType } = await opened();
    expect(await shape(exerciseId)).toBe('w');

    await assignPulleyToOccurrence(db, exerciseId, 'A');
    expect(
      await reshapeOpeningSetsForPulley(db, USER, newId, exerciseId, 'A', sameType, clock),
    ).toBe(true);
    expect(await shape(exerciseId)).toBe('uuw');
  });

  it('leaves the rows alone once any set has a value or is done', async () => {
    await trained('A', 2);
    const valued = await opened();
    await addSet(db, newId, valued.exerciseId, {}, clock);
    await updateSet(db, (await listSets(db, valued.exerciseId))[1]!.id, { reps: 8 }, clock);
    const done = await opened();
    await markSetDone(db, (await listSets(db, done.exerciseId))[0]!.id, true, clock);

    for (const { exerciseId, sameType } of [valued, done]) {
      const before = await listSets(db, exerciseId);
      expect(
        await reshapeOpeningSetsForPulley(db, USER, newId, exerciseId, 'A', sameType, clock),
      ).toBe(false);
      expect(await listSets(db, exerciseId)).toEqual(before);
    }
  });

  it('opens a pulley with no history on a single blank set, as addOpeningSets does', async () => {
    await trained(null, 2);
    const { exerciseId, sameType } = await opened();
    expect(await shape(exerciseId)).toBe('uuw');

    await reshapeOpeningSetsForPulley(db, USER, newId, exerciseId, 'C', sameType, clock);
    expect(await shape(exerciseId)).toBe('w');
  });

  it('keeps the planned number of sets', async () => {
    await trained('A', 2);
    const sessionId = await startSession(db, USER, newId, {}, clock);
    await renameSession(db, USER, sessionId, 'Push', clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    const sameType = await getSessionType(db, sessionId);
    const plan = { sameType, targetSets: 4 };
    await addOpeningSets(db, USER, newId, sessionId, exerciseId, 'Cable Fly', plan, clock);
    expect(await shape(exerciseId)).toBe('wwww');

    await reshapeOpeningSetsForPulley(db, USER, newId, exerciseId, 'A', sameType, clock);
    expect(await shape(exerciseId)).toBe('uuww');
  });
});

describe('a pulley stays with the exercise it was picked for', () => {
  it('is cleared when an untouched exercise is swapped for another', async () => {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    await addSet(db, newId, exerciseId, {}, clock);
    await assignPulleyToOccurrence(db, exerciseId, 'A');

    const kept = await swapSessionExercise(db, newId, exerciseId, 'Lat Pulldown', clock);
    expect(kept).toBe(exerciseId);
    expect((await listSessionExercises(db, sessionId))[0]!.pulley_id).toBeNull();
  });

  it('stays on the done part, and the replacement starts with none, when a swap splits', async () => {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    const setId = await addSet(db, newId, exerciseId, { weightKg: 20, reps: 10 }, clock);
    await markSetDone(db, setId, true, clock);
    await assignPulleyToOccurrence(db, exerciseId, 'A');

    await swapSessionExercise(db, newId, exerciseId, 'Lat Pulldown', clock);
    expect(
      (await listSessionExercises(db, sessionId)).map((e) => [e.exercise_key, e.pulley_id]),
    ).toEqual([
      ['Cable Fly', 'A'],
      ['Lat Pulldown', null],
    ]);
  });

  it('is not copied when a workout is repeated', async () => {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    await addSet(db, newId, exerciseId, { weightKg: 20, reps: 10 }, clock);
    await assignPulleyToOccurrence(db, exerciseId, 'A');
    await finishSession(db, USER, sessionId, {}, clock);

    const repeated = (await repeatSession(db, USER, newId, sessionId, clock))!;
    expect((await listSessionExercises(db, repeated))[0]!.pulley_id).toBeNull();
  });
});

describe('managing a pulley', () => {
  const LATER = '2026-12-01T09:00:00.000Z';

  it('is renamed in place, keeping its id and the occurrences tagged with it', async () => {
    const pulley = await createPulley(db, USER, newId, 'Cable Fly', { name: 'Old' }, clock);
    const sessionId = await startSession(db, USER, newId, {}, clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    await assignPulleyToOccurrence(db, exerciseId, pulley.id);

    const renamed = await renamePulley(db, pulley.id, 'New', () => LATER);
    expect(renamed).toMatchObject({ id: pulley.id, name: 'New', updated_at: LATER });
    expect((await listActivePulleys(db, USER, ['Cable Fly'])).map((p) => p.name)).toEqual(['New']);
    expect((await listSessionExercises(db, sessionId))[0]!.pulley_id).toBe(pulley.id);
  });
});

describe('setting a pulley’s difficulty', () => {
  it('sets, changes and clears it', async () => {
    const pulley = await createPulley(db, USER, newId, 'Cable Fly', { name: 'A' }, clock);
    expect((await setPulleyDifficulty(db, pulley.id, 'easy', clock)).difficulty).toBe('easy');
    expect((await setPulleyDifficulty(db, pulley.id, 'hard', clock)).difficulty).toBe('hard');
    expect((await setPulleyDifficulty(db, pulley.id, null, clock)).difficulty).toBeNull();
  });
});

describe('pulley names by id', () => {
  it('names each pulley asked for, archived ones included, and skips unknown ids', async () => {
    const kept = await createPulley(db, USER, newId, 'Cable Fly', { name: 'Kept' }, clock);
    const gone = await createPulley(db, USER, newId, 'Cable Fly', { name: 'Gone' }, clock);
    await createPulley(db, USER, newId, 'Cable Fly', { name: 'Not asked' }, clock);
    await archivePulley(db, gone.id, clock);

    expect(await pulleyNamesById(db, [kept.id, gone.id, 'missing'])).toEqual({
      [kept.id]: 'Kept',
      [gone.id]: 'Gone',
    });
    expect(await pulleyNamesById(db, [])).toEqual({});
  });
});

describe('archiving a pulley', () => {
  it('stops offering it but keeps the row and the history tagged with it', async () => {
    const gone = await createPulley(db, USER, newId, 'Cable Fly', { name: 'Gone' }, clock);
    await createPulley(db, USER, newId, 'Cable Fly', { name: 'Kept' }, clock);
    const sessionId = await startSession(db, USER, newId, {}, clock);
    const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    await assignPulleyToOccurrence(db, exerciseId, gone.id);
    await addSet(db, newId, exerciseId, { weightKg: 20, reps: 10 }, clock);
    await finishSession(db, USER, sessionId, {}, clock);

    const archived = await archivePulley(db, gone.id, () => '2026-12-01T09:00:00.000Z');
    expect(archived).toMatchObject({
      id: gone.id,
      name: 'Gone',
      deleted_at: '2026-12-01T09:00:00.000Z',
    });
    expect((await listActivePulleys(db, USER, ['Cable Fly'])).map((p) => p.name)).toEqual(['Kept']);
    expect((await listSessionExercises(db, sessionId))[0]!.pulley_id).toBe(gone.id);
    expect(
      (await getPreviousSessionSets(db, USER, 'Cable Fly', undefined, null, gone.id)).map(
        (set) => set.weight_kg,
      ),
    ).toEqual([20]);
  });
});

describe('the best set on each pulley', () => {
  /** One finished workout: a Cable Fly card per entry of `[pulleyId, sets]`, set = `[kg, reps, warm-up?]`. */
  async function trained(...cards: [string | null, [number, number, boolean?][]][]) {
    const sessionId = await startSession(db, USER, newId, {}, clock);
    for (const [pulleyId, sets] of cards) {
      const exerciseId = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
      await assignPulleyToOccurrence(db, exerciseId, pulleyId);
      for (const [weightKg, reps, isWarmup] of sets) {
        await addSet(db, newId, exerciseId, { weightKg, reps, isWarmup }, clock);
      }
    }
    await finishSession(db, USER, sessionId, {}, clock);
  }

  it('is the heaviest working set per pulley, reps breaking a tie, warm-ups ignored', async () => {
    const a = await createPulley(db, USER, newId, 'Cable Fly', { name: 'A' }, clock);
    const b = await createPulley(db, USER, newId, 'Cable Fly', { name: 'B' }, clock);
    await createPulley(db, USER, newId, 'Cable Fly', { name: 'Never used' }, clock);
    await trained([a.id, [[60, 5, true], [30, 8], [30, 10]]], [b.id, [[15, 12]]]);
    await trained([a.id, [[25, 15]]], [null, [[99, 1]]]);

    expect(await bestSetPerPulley(db, USER, 'Cable Fly')).toEqual({
      [a.id]: { weight_kg: 30, reps: 10 },
      [b.id]: { weight_kg: 15, reps: 12 },
    });
  });

  it('counts only this user and this exercise', async () => {
    const a = await createPulley(db, USER, newId, 'Cable Fly', { name: 'A' }, clock);
    await trained([a.id, [[20, 10]]]);
    const sessionId = await startSession(db, 'user-2', newId, {}, clock);
    const other = await addExerciseToSession(db, newId, sessionId, 'Cable Fly', clock);
    await assignPulleyToOccurrence(db, other, a.id);
    await addSet(db, newId, other, { weightKg: 80, reps: 10 }, clock);

    expect(await bestSetPerPulley(db, USER, 'Cable Fly')).toEqual({
      [a.id]: { weight_kg: 20, reps: 10 },
    });
    expect(await bestSetPerPulley(db, USER, 'Lat Pulldown')).toEqual({});
  });
});

describe('pulleys shared across a pool', () => {
  it('offers a pulley made under one exercise to every exercise listed with it', async () => {
    await createPulley(db, USER, newId, 'Lat Pulldown', { name: 'Gym A' }, clock);
    await createPulley(db, USER, newId, 'Close-Grip Lat Pulldown', { name: 'Gym B' }, clock);
    await createPulley(db, USER, newId, 'Seated Cable Row', { name: 'Row station' }, clock);
    const pool = ['Lat Pulldown', 'Close-Grip Lat Pulldown', 'Straight-Arm Pulldown'];
    expect((await listActivePulleys(db, USER, pool)).map((p) => p.name)).toEqual(['Gym A', 'Gym B']);
    expect((await listActivePulleys(db, USER, ['Seated Cable Row'])).map((p) => p.name)).toEqual([
      'Row station',
    ]);
    expect(await listActivePulleys(db, USER, [])).toEqual([]);
  });
});
