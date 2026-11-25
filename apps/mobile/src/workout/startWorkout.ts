/**
 * What "start a workout" should start, decided from today's workout state alone.
 *
 * An open session always wins — starting a second would strand the first unfinished, and resuming
 * is what someone returning mid-workout expects. Otherwise today's planned day starts if one is
 * scheduled; a rest day, an unplanned day and no plan at all alike fall through to an empty
 * workout, so the action always does something useful.
 *
 * Pure on purpose: the caller performs the session creation and navigation each decision implies
 * (`resume` and `start-empty` only navigate; `start-plan-day` creates from the plan day first).
 */

export type StartWorkoutAction =
  | { kind: 'resume' }
  | { kind: 'start-plan-day'; planDayId: string }
  | { kind: 'start-empty' };

export function resolveStartWorkout(state: {
  hasActiveSession: boolean;
  planDayId?: string | null;
}): StartWorkoutAction {
  if (state.hasActiveSession) return { kind: 'resume' };
  if (state.planDayId) return { kind: 'start-plan-day', planDayId: state.planDayId };
  return { kind: 'start-empty' };
}
