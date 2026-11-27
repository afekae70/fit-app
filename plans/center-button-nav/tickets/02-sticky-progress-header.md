# 02: Sticky progress header

**What to build:** A user scrolling the progress screen always sees the screen title ("התקדמות")
pinned at the top, so they never lose track of where they are. Only the title pins — the
week-summary link and every card scroll normally beneath it. A subtle frosted backdrop appears
behind the pinned title only once content is scrolling under it: absent at the top of the screen,
fading in as the user scrolls down, so no hard bar appears when there is nothing behind the title.

Pin the title using the scroll view's native sticky-header support (the title as the sticky index),
rather than a separate overlay. Reuse the same blur treatment the tab bar already uses for the
frosted backdrop, and drive its opacity from the scroll offset. This slice touches only the
progress screen and is independent of the tab-bar work.

**Blocked by:** None (can start immediately).

**Status:** done (branch `center-button-nav`, commit c461039)

- [x] The progress title stays visible at the top of the screen while the content scrolls beneath it.
- [x] The week-summary link and all cards scroll normally; only the title is pinned.
- [x] A frosted/blur backdrop behind the title is absent at the top and fades in as content scrolls
  under it.
- [x] Layout is correct in Hebrew (RTL) — logical properties only.
- [x] The backdrop fade respects the reduced-motion preference.
- [x] Pull-to-refresh on the progress screen still works.
- [x] No new native dependency; `npm run typecheck && npm test` pass.
