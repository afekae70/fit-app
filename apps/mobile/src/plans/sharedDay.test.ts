/**
 * A workout through a link and back into someone else's plan, against real SQLite: the round
 * trip is what has to hold, and a damaged link must be refused rather than half-read.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import type { SqlExecutor } from '../db/executor.js';
import {
  addPlanDay,
  addPlanDayExercise,
  createPlan,
  getPlanDay,
  listPlanDays,
  setPlanDayTiming,
} from '../db/plans.js';
import { createTestExecutor } from '../db/testUtils.js';
import { decodeSharedDay, encodeSharedDay, saveSharedDay, sharedDayUrl } from './sharedDay.js';

let db: SqlExecutor;
let counter = 0;
const newId = () => `id-${++counter}`;
const clock = () => '2026-12-08T10:00:00.000Z';

const encodeRaw = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

beforeEach(() => {
  db = createTestExecutor();
  counter = 0;
});

async function sendersDay() {
  const plan = await createPlan(db, 'sender', newId, 'Mine', clock);
  const dayId = await addPlanDay(db, newId, plan, 'חזה גב בסיס', clock);
  await addPlanDayExercise(
    db,
    newId,
    dayId,
    'Barbell Bench Press',
    {
      targetSets: 4,
      targetRepsMin: 6,
      targetRepsMax: 8,
      notes: 'הפסקה של 2 דקות',
    },
    clock,
  );
  await addPlanDayExercise(
    db,
    newId,
    dayId,
    'Pull-Up',
    {
      targetSets: null,
      targetRepsMin: null,
      targetRepsMax: null,
    },
    clock,
  );
  return (await getPlanDay(db, dayId))!;
}

describe('shared day', () => {
  it('arrives in the recipient plan exactly as it was sent', async () => {
    const day = await sendersDay();
    const code = encodeSharedDay(day, day.name!);
    expect(sharedDayUrl(code)).toMatch(/^https:\/\/justfittraining\.com\/shared-day\?d=[\w-]+$/);

    const shared = decodeSharedDay(code)!;
    const recipientPlan = await createPlan(db, 'recipient', newId, 'Theirs', clock);
    const savedId = await saveSharedDay(db, newId, recipientPlan, shared, clock);

    const saved = (await getPlanDay(db, savedId))!;
    expect(saved.plan_id).toBe(recipientPlan);
    expect(saved.name).toBe('חזה גב בסיס');
    expect(saved.work_seconds).toBeNull();
    expect(
      saved.exercises.map((e) => [
        e.exercise_key,
        e.target_sets,
        e.target_reps_min,
        e.target_reps_max,
        e.notes,
      ]),
    ).toEqual([
      ['Barbell Bench Press', 4, 6, 8, 'הפסקה של 2 דקות'],
      ['Pull-Up', null, null, null, null],
    ]);
  });

  it('keeps a timed workout timed', async () => {
    const day = await sendersDay();
    await setPlanDayTiming(db, day.id, { workSeconds: 40, restSeconds: 20, rounds: 3 }, clock);
    const shared = decodeSharedDay(encodeSharedDay((await getPlanDay(db, day.id))!, 'HIIT'))!;
    expect(shared.timing).toEqual({ workSeconds: 40, restSeconds: 20, rounds: 3 });

    const plan = await createPlan(db, 'recipient', newId, 'Theirs', clock);
    const saved = (await getPlanDay(db, await saveSharedDay(db, newId, plan, shared, clock)))!;
    expect([saved.work_seconds, saved.rest_seconds, saved.rounds]).toEqual([40, 20, 3]);
  });

  it('goes after the workouts already in the plan', async () => {
    const day = await sendersDay();
    const plan = await createPlan(db, 'recipient', newId, 'Theirs', clock);
    await addPlanDay(db, newId, plan, 'Legs', clock);
    await saveSharedDay(db, newId, plan, decodeSharedDay(encodeSharedDay(day, 'Shared'))!, clock);
    expect((await listPlanDays(db, plan)).map((d) => [d.day_index, d.name])).toEqual([
      [1, 'Legs'],
      [2, 'Shared'],
    ]);
  });

  it('refuses a damaged or foreign link instead of half-reading it', () => {
    const good = { v: 1, n: 'Day', e: [['Squat', 3, 8, 12]] };
    expect(decodeSharedDay(encodeRaw(good))).not.toBeNull();

    for (const bad of [
      undefined,
      '',
      'not base64 !!',
      encodeRaw({ ...good, v: 2 }),
      encodeRaw({ ...good, n: '' }),
      encodeRaw({ ...good, e: [] }),
      encodeRaw({ ...good, e: [['Squat', 0, 8, 12]] }),
      encodeRaw({ ...good, e: [['Squat', 3, 12, 8]] }),
      encodeRaw({ ...good, e: [['Squat', 3.5, 8, 12]] }),
      encodeRaw({ ...good, e: [['', 3, 8, 12]] }),
      encodeRaw({ ...good, t: [0, 10, 3] }),
      encodeRaw({ ...good, e: Array.from({ length: 61 }, () => ['Squat', 3, 8, 12]) }),
    ]) {
      expect(decodeSharedDay(bad)).toBeNull();
    }
  });
});
