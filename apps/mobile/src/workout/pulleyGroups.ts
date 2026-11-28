/**
 * Which pool of pulleys a cable exercise draws from.
 *
 * Pulleys were defined per exercise (docs/specs/pulley-tracking.md), so the same machine had to be
 * added again under every exercise done on it. The owner asked on 2026-11-28 for pools instead:
 * every pulldown sharing one list, every cable row another, every other cable exercise a third —
 * "similar but different from each other". A pulley made under any member of a pool is offered to
 * all of them.
 *
 * Only the list is shared. The numbers are not: "last time", the opening sets and each pulley's
 * best set are still read per exercise and per pulley, so a pulldown's 60 kg is never set against a
 * row's.
 */

import { EXERCISE_SEED, type ExerciseSeed } from '@fit/shared/catalog';

export type PulleyGroup = 'pulldown' | 'cable_row' | 'cable';

/** The equipment a pulley can belong to: the cable stations. */
const CABLE_EQUIPMENT = new Set(['cable_machine', 'lat_pulldown', 'seated_row_machine']);

/** The pool an exercise's pulleys come from, or null when it is not done on a cable at all. */
export function pulleyGroupOf(exercise: ExerciseSeed | undefined): PulleyGroup | null {
  if (!exercise || !CABLE_EQUIPMENT.has(exercise.equipmentSlug)) return null;
  if (exercise.equipmentSlug === 'lat_pulldown' || /pulldown/i.test(exercise.nameEn)) return 'pulldown';
  if (exercise.equipmentSlug === 'seated_row_machine' || /\brow\b/i.test(exercise.nameEn)) {
    return 'cable_row';
  }
  return 'cable';
}

const KEYS_BY_GROUP = new Map<PulleyGroup, string[]>();
for (const exercise of EXERCISE_SEED) {
  const group = pulleyGroupOf(exercise);
  if (!group) continue;
  const keys = KEYS_BY_GROUP.get(group) ?? [];
  keys.push(exercise.nameEn);
  KEYS_BY_GROUP.set(group, keys);
}

/** Every catalogue exercise in a pool, by key: whose pulleys an exercise in it is offered. */
export function pulleyGroupKeys(group: PulleyGroup): readonly string[] {
  return KEYS_BY_GROUP.get(group) ?? [];
}
