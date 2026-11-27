# 01: Start-workout resolver (pure module)

**What to build:** A user who triggers "start a workout" always gets the right thing started:
today's planned workout when a plan day is scheduled for today, and an empty workout on a rest
day, an unplanned day, or when there is no plan at all. An already-open session still wins and is
resumed rather than a second one being started.

Today the Today screen already does this inside its own `startWorkout` callback. Pull that
decision out into a standalone pure resolver that, given today's workout state, returns the action
to take — *start-from-plan-day(dayId)* or *start-empty* — without touching the database or the
navigator itself. Mirror the existing `tabSwipe.ts` rule module: a pure function, tested in
isolation. Then rewire the Today screen's `startWorkout` onto the resolver with no change to what
the user sees. This readies the single decision the center button will reuse, so it exists and is
covered before any UI leans on it.

The session-creation and navigation paths the resolver delegates to already exist
(`startSessionFromPlanDay` and the empty-workout path that lands on the Workouts tab) and are
covered by repository-layer tests; only the resolver's decision is asserted here.

**Blocked by:** None (can start immediately).

**Status:** done (branch `center-button-nav`, commit ce5c2ce)

- [x] A pure resolver module returns *start-from-plan-day* with the correct plan-day id when a plan
  day is scheduled for today.
- [x] It returns *start-empty* on a scheduled rest day, an unplanned day, and when there is no plan.
- [x] It expresses "an open session wins" (resume rather than start a second), consistent with
  today's behaviour.
- [x] Unit tests cover every state (planned / rest / unplanned / no plan, and open-session-present),
  with no database or navigator mock.
- [x] The Today screen's start-workout action is rewired onto the resolver with identical observed
  behaviour.
- [x] `npm run typecheck && npm test` pass. (One unrelated pre-existing typecheck
  error in `NotificationRouter.tsx`, identical to `main`, is outside this feature.)
