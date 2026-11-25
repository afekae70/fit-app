/**
 * Pulley definitions, against real SQLite through the `SqlExecutor` seam.
 */

import { beforeEach, describe, expect, it } from 'vitest';

import type { SqlExecutor } from './executor.js';
import { createPulley, listActivePulleys } from './pulleys.js';
import { createTestExecutor } from './testUtils.js';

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
    await createPulley(db, USER, newId, 'Cable Fly', { name: 'B', difficulty: 'easy' }, clock);

    const listed = await listActivePulleys(db, USER, 'Cable Fly');
    expect(listed.map((p) => [p.name, p.order_index])).toEqual([
      ['A', 0],
      ['B', 1],
    ]);
  });

  it('leaves archived pulleys out', async () => {
    const gone = await createPulley(db, USER, newId, 'Cable Fly', { name: 'Gone' }, clock);
    await createPulley(db, USER, newId, 'Cable Fly', { name: 'Kept' }, clock);
    await db.run(`UPDATE exercise_pulleys SET deleted_at = ? WHERE id = ?`, [clock(), gone.id]);

    expect((await listActivePulleys(db, USER, 'Cable Fly')).map((p) => p.name)).toEqual(['Kept']);
  });

  it('is empty for an exercise with no pulleys', async () => {
    expect(await listActivePulleys(db, USER, 'Cable Fly')).toEqual([]);
  });
});
