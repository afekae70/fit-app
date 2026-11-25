/**
 * The one effect behind "start a workout": resolve the decision, create a session only for a
 * planned day, then land on the Workouts tab. Both callers — the Today screen and the bottom
 * bar's center button — share this so the orchestration lives in one place.
 *
 * It is kept out of `startWorkout.ts` on purpose: that module stays import-clean (no native db
 * or router) so its pure resolver can be imported under vitest, which cannot load `expo-sqlite`.
 * The caller passes the executor it already has and, where it has one, the plan day it already
 * resolved — so the Today screen reuses its loaded workout rather than reading it again.
 */

import { router } from 'expo-router';

import { startSessionFromPlanDay } from '../db/plans.js';
import { getExecutor, newId } from '../db/provider.js';
import { getActiveSession } from '../db/workouts.js';
import { resolveStartWorkout } from './startWorkout.js';

export async function startWorkoutFromState(
  db: Awaited<ReturnType<typeof getExecutor>>,
  userId: string,
  planDayId: string | null | undefined,
): Promise<void> {
  const action = resolveStartWorkout({
    hasActiveSession: !!(await getActiveSession(db, userId)),
    planDayId,
  });
  if (action.kind === 'start-plan-day') {
    await startSessionFromPlanDay(db, userId, newId, action.planDayId);
  }
  router.push('/(tabs)/workouts');
}
