# 03: Center button + speed-dial + scrim

**What to build:** A user on any tab sees a prominent raised "+" button in the middle of the bottom
bar — the one obvious home for the app's central actions. All four existing tabs stay, split two
each side of the button; the button is an action launcher, not a fifth screen. Tapping it springs
up a speed-dial of exactly three icon actions above the button: **start a workout**, **weigh in**,
and **log a meal**. "Start a workout" uses the resolver from ticket 01; "weigh in" opens the
metrics screen; "log a meal" opens the food screen. The "+" rotates into an "×" while the menu is
open, a dimmed scrim covers the screen behind the menu, and tapping the scrim or the "×" closes the
menu without taking any action — opening it is never a commitment.

The existing in-app action-sheet provider is deliberately not used; this is a new speed-dial
presentation component. Animate transform and opacity only (native driver); never mix a
native-driver value with a colour/layout value on one node — split across nested nodes per the
project's hard rule. Verify the center button, the speed-dial stack and any offsets lay out
correctly in Hebrew (RTL), using logical properties.

**Blocked by:** 01 (start-workout resolver) — the "start a workout" action calls it.

**Status:** done (branch `center-button-nav`, commit 45d075c)

- [x] A raised "+" center button sits mid-bar with the four tabs split two each side; it changes no
  route and does not participate in route state.
- [x] Tapping the button opens a speed-dial of exactly three icon actions that animate up from behind
  it: start workout, weigh in, log a meal.
- [x] "Start a workout" begins the right workout via the ticket-01 resolver; "weigh in" opens
  metrics; "log a meal" opens food.
- [x] The "+" rotates to "×" when open and back when closed.
- [x] A dimmed scrim covers the screen while the menu is open; tapping the scrim or the "×" closes it
  with no action taken.
- [x] Animations use the native driver (transform/opacity) with no mixed-driver node; the speed-dial
  and glyph respect the reduced-motion preference.
- [x] Layout is correct in Hebrew (RTL) — logical properties only.
- [x] No new native dependency; `npm run typecheck && npm test` pass.
