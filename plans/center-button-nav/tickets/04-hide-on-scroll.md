# 04: Hide-on-scroll for the whole bar

**What to build:** A user scrolling down through any tab screen sees the whole bottom bar — the four
tabs and the center button together, as one unit — slide out of the way to give the content room,
and scrolling back up brings it straight back. The bar stays visible at the top of a screen and on
a screen too short to scroll, so it never hides when there is nothing to scroll past, and it behaves
the same way on every scrolling tab screen.

Build the show/hide decision as a standalone pure module — given a scroll delta and the current
visibility/offset, it returns show or hide, including the at-top and too-short-to-scroll cases —
mirroring the `tabSwipe.ts` rule and its tests, and unit-tested the same way. Carry scroll state
from the active tab screen to the bar through a single app-level scroll signal (a context/shared
value): each scrolling tab screen feeds its offset in, the bar subscribes and translates itself
off/on screen. This is the one cross-cutting seam the feature adds; keep it at the layout level.
Translate with the native driver. Confirm the signal coexists with the existing swipe-between-tabs
`PanResponder` and with pull-to-refresh on each screen — none of the three cancels another.

**Blocked by:** 03 (center button) — the bar must hide and return as a single unit with the center
button inside the translated container.

**Status:** done (branch `center-button-nav`, commit caa781f)

- [x] Scrolling down a tab screen slides the whole bar (tabs and center button together) off screen;
  scrolling up returns it immediately.
- [x] The bar stays visible at the top of a screen and on a screen too short to scroll.
- [x] The behaviour is identical across every scrolling tab screen.
- [x] The show/hide rule is a pure module, unit-tested over scroll-delta/state cases including at-top
  and short-content.
- [x] The bar translation uses the native driver and respects the reduced-motion preference.
- [x] Swipe-between-tabs (and its disabled-during-workout behaviour) and pull-to-refresh still work
  alongside the scroll signal; none cancels another.
- [x] No new native dependency; `npm run typecheck && npm test` pass.
