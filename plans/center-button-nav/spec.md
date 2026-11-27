# Center-button navigation, hide-on-scroll, and sticky progress header

> **Status: implemented** on branch `center-button-nav` (all four tickets done).
> Verified with `npm test` (full suite green) and `npm run typecheck` (clean apart from one
> unrelated pre-existing error in `NotificationRouter.tsx`). On-device visual confirmation of the
> animations, sticky header and hide-on-scroll is left to the developer (Expo Go SDK-54 pin).

## Problem Statement

The bottom navigation is a flat bar of four equal tabs (היום · אימון · תוכנית · התקדמות).
The actions the user reaches for most — starting a workout, logging a meal, weighing in — have no
single obvious home in the bar; each is several taps away through a tab and then a card. The bar
also stays on screen the whole time, eating vertical space while the user is reading long,
scrolling content. On the progress screen specifically, the screen title ("התקדמות") scrolls away
with the content, so after a short scroll the user loses the label that tells them where they are.

## Solution

Give the bottom bar a raised **center button** that opens a **speed-dial** of the central
actions: start a workout, weigh in, log a meal. Keep all four existing tabs — the center button is
an action launcher, not a fifth screen. While the user scrolls down through a tab screen, the whole
bar (center button included) slides out of the way to give content room; scrolling back up brings
it straight back. On the progress screen, pin the title to the top so it stays visible as the
content scrolls beneath it, with a subtle frosted backdrop fading in once there is content behind
it.

## User Stories

1. As a user on any tab, I want a prominent center button in the bottom bar, so that the app's main
   actions have one obvious, reachable home.
2. As a user, I want tapping the center button to open a short menu of central actions, so that I
   can choose what to start without first navigating to a specific tab.
3. As a user, I want the center button's menu to offer "start a workout", so that I can begin
   training from anywhere in one tap.
4. As a user on a planned training day, I want "start a workout" to begin today's planned workout,
   so that I don't have to find it in the plan first.
5. As a user on a rest day or an unplanned day, I want "start a workout" to begin an empty workout,
   so that the button always does something useful even when nothing is scheduled.
6. As a user, I want the center button's menu to offer "weigh in", so that I can record a body
   weight quickly from any screen.
7. As a user, I want the center button's menu to offer "log a meal", so that I can record food
   quickly from any screen.
8. As a user, I want the menu items to appear as icons that spring up above the button
   (speed-dial), so that the central actions feel immediate and distinct from ordinary navigation.
9. As a user, I want the center button to show a "+" that rotates into a "×" when the menu is open,
   so that it is obvious the button opens more and how to close it.
10. As a user, I want a dimmed backdrop (scrim) behind the open menu, so that the menu reads as a
    temporary overlay and I can tap anywhere outside it to dismiss.
11. As a user, I want tapping the scrim or the "×" to close the menu without taking an action, so
    that opening the menu is never a commitment.
12. As a user, I want to keep all four existing tabs (היום · אימון · תוכנית · התקדמות), so that no
    navigation I rely on is removed by the new button.
13. As a user, I want the four tabs split evenly around the center button (two each side), so that
    the bar still reads as a balanced navigation bar.
14. As a user scrolling down through a tab screen, I want the bottom bar to slide away, so that more
    of the content I'm reading is visible.
15. As a user, I want the bar to come back as soon as I scroll up, so that navigation is one small
    gesture away at all times.
16. As a user, I want the whole bar — tabs and center button together — to hide and return as a
    single unit, so that the bar never appears half-present.
17. As a user, I want hide-on-scroll to behave the same on every scrolling tab screen, so that the
    bar's behaviour is predictable across the app.
18. As a user at the top of a screen, or on a screen too short to scroll, I want the bar to stay
    visible, so that it never hides when there is nothing to scroll past.
19. As a user on the progress screen, I want the title to stay pinned at the top while I scroll, so
    that I always know which screen I'm on.
20. As a user on the progress screen, I want a subtle frosted backdrop to appear behind the pinned
    title only once content is scrolling beneath it, so that the title stays legible without a hard
    bar appearing when I'm at the top.
21. As a user on the progress screen, I want only the title pinned — the week summary and the cards
    scroll normally — so that the pinned area stays minimal.
22. As a Hebrew (RTL) user, I want the center button, the speed-dial, and the sticky header to lay
    out correctly right-to-left, so that the experience matches the rest of the app.
23. As a user who prefers reduced motion, I want the speed-dial and hide-on-scroll transitions to
    respect that preference, so that motion I've asked to avoid is minimised.
24. As a user mid-workout, I want the existing swipe-between-tabs behaviour to keep working (and to
    stay disabled during a workout), so that the new scroll handling doesn't break tab swiping.
25. As a user, I want pull-to-refresh on the progress and other screens to keep working alongside
    hide-on-scroll, so that one gesture doesn't cancel the other.

## Implementation Decisions

- **Keep the custom tab bar.** The existing custom bottom-bar component is extended rather than
  replaced; the four routes and their order are unchanged. The center button is inserted as a
  non-route action element between the second and third tabs.
- **Center button is an action, not a screen.** It does not participate in route state. Its only
  job is to toggle the speed-dial menu.
- **Speed-dial, not a bottom sheet.** The three actions render as icon buttons that animate up from
  behind the center button. This is a new presentation component. The existing in-app action-sheet
  provider is deliberately **not** used here (it was the simpler alternative and was declined in
  favour of the speed-dial).
- **Menu actions:** exactly three — start workout, weigh in, log a meal. "Weigh in" routes to the
  metrics screen; "log a meal" routes to the food screen; "start workout" resolves its target (see
  below).
- **Start-workout resolution.** A small pure resolver decides, from today's workout state, whether
  "start workout" begins today's planned workout (when a plan day is scheduled for today) or an
  empty workout (rest day, unplanned day, or no plan). The resolver returns the decision only; the
  actual session creation reuses the existing "start from plan day" and "start empty" paths. The
  today's-workout lookup that currently lives inside the Today screen is extracted into a shared
  helper so the center button can reach it without duplicating the logic.
- **Button affordance:** a "+" glyph that rotates to "×" when open; transform/opacity animation
  only (native driver). A dimmed scrim covers the screen while the menu is open and dismisses it on
  tap.
- **Hide-on-scroll via a shared scroll signal.** A single app-level signal (a context/shared value)
  carries scroll state from whichever tab screen is active to the tab bar. Each scrolling tab
  screen feeds its scroll offset into this signal; the tab bar subscribes and translates itself
  off/on screen. This is the one cross-cutting seam the feature adds, kept at the layout level.
- **Visibility is a pure decision.** The rule that turns a scroll delta (and current state) into
  "show" or "hide" is a standalone pure module, mirroring the existing swipe-direction rule module.
  The bar component only consumes its output. Includes the "stay shown near the top / when content
  is too short to scroll" cases.
- **Sticky progress header.** On the progress screen the title row is pinned using the scroll
  view's native sticky-header support (title as the sticky index); the week-summary link and all
  cards scroll beneath it. A frosted (blur) backdrop behind the pinned title fades in based on
  scroll offset, reusing the same blur treatment the tab bar already uses.
- **No new native dependency.** All of the above uses modules already in the app (blur, Animated,
  Pressable, PanResponder); nothing here requires a dev-client rebuild.
- **Animation driver safety.** No node mixes a native-driver (transform/opacity) value with a
  non-native one (colour/layout); where both are needed they are split across nested nodes, per the
  project's hard rule.

## Testing Decisions

Good tests here assert **external behaviour** at the highest seam, not component internals or
animation frames. The UI pieces (the rotating glyph, the spring, the blur fade) are configuration
and are not unit-tested; they are verified by eye.

- **Bar-visibility rule (pure module).** Unit-tested directly: given a scroll delta and current
  visibility/offset, it returns show/hide, including the top-of-screen and short-content cases.
  **Prior art:** the existing swipe-direction rule module and its tests (`tabSwipe.ts` /
  `tabAfterSwipe`), which is the pattern to copy — a pure rule extracted from the gesture/scroll
  handler and tested in isolation.
- **Start-workout resolver (pure module).** Unit-tested: given today's workout state (planned day
  present / rest day / unplanned / no plan) it returns the correct action (start-from-plan-day with
  the right day, or start-empty). The session-creation functions it delegates to already exist and
  are covered by the repository-layer tests; this resolver only needs its decision asserted.
- These are the only two seams the feature adds, and they are kept pure so no mock of the database
  or the navigator is needed. Repository/database behaviour (creating a session from a plan day) is
  already tested against the real-SQLite executor seam and is not re-tested here.

## Out of Scope

- Any change to the four tab routes themselves, their order, or their screens' content (beyond
  feeding the shared scroll signal).
- Replacing the navigation library or introducing a gesture/animation library.
- Changing how a workout session is created, stored, or finished.
- The rest-day / unplanned-day design philosophy elsewhere in the app (the center button's
  "start empty" fallback is intentionally an exception for the explicit action, not a change to the
  Today screen's cards).
- Making the sticky-header or hide-on-scroll behaviour configurable by the user.
- Adding more than the three agreed speed-dial actions.

## Further Notes

- **RTL:** use logical properties only; the center button sits mid-bar so it is unaffected by
  direction, but the speed-dial stack and any offsets must be verified in Hebrew layout. Gesture
  deltas (scroll direction) are physical and do not mirror.
- **Verification limits:** the app cannot be launched from this environment (Expo Go is pinned to
  SDK 54 on the target device); automated verification is `npm run typecheck && npm test`. Visual
  and on-device confirmation of the animations, the sticky header, and hide-on-scroll is left to
  the developer.
- **Interaction risk to watch:** the shared scroll signal must coexist with the existing
  swipe-between-tabs `PanResponder` and with pull-to-refresh on each screen; confirm none of the
  three cancels another.
