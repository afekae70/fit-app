# Project conventions

Read this before changing code. These are the rules that were learned the hard way — each one
here cost real debugging time at least once.

## Architecture in one paragraph

An Expo/React Native app (`apps/mobile`) that is **offline-first**: every mutation writes
straight to local SQLite, and the UI reloads from the database rather than trusting component
state. A Fastify service (`apps/api`) exists for exactly one reason — to hold the LLM key, which
must never ship inside the app bundle. `packages/shared` holds the physiology calculations and
Zod schemas that both sides import, so the number on screen and the number the coach reasons
about can never drift apart.

## Hard rules

### Never mix animation driver modes on one node

Putting a `useNativeDriver: true` animated value and a `useNativeDriver: false` one in the same
`Animated` component's style array is a **fatal crash**, not a warning:

```
Attempting to run JS driven animation on animated node that has been moved to "native" earlier
```

Colour and layout properties cannot use the native driver; `opacity` and `transform` can. When a
component needs both, split it into nested `Animated.View`s, one per driver mode — see
`SegmentButton` in `src/components/ui.tsx`, which is the fix for a crash this actually caused.

### Never add a native module without saying so

`expo-haptics`, `expo-linear-gradient`, `react-native-ble-plx` and friends contain native code.
Adding one means the installed dev client is stale and **must be rebuilt** — the JS will load and
then fail at the call site. When a feature seems to want a new native dependency, prefer a
core-React-Native solution: `PanResponder` is why `SwipeableRow` and the weight chart's scrub
work without `react-native-gesture-handler`.

### Every screen is RTL-first

Hebrew is the primary language. Use logical properties only — `marginStart`/`marginEnd`,
`paddingStart`/`paddingEnd`, `textAlign: 'auto'` — never `left`/`right`. React Native mirrors the
logical ones automatically.

The exception is **gestures**: a touch's `dx` is a physical delta and does not mirror, so a
swipe direction has to be flipped explicitly against `I18nManager.isRTL` (see `SwipeableRow`).
Note it keys off `I18nManager.isRTL`, not the active i18next language — the two disagree briefly
after a language switch, until the app is reopened.

### Styles are functions of the palette

`const createStyles = (colors: ColorPalette) => StyleSheet.create({...})` at module scope, and
each component does `const { colors } = useTheme()` plus
`useMemo(() => createStyles(colors), [colors])`. A `StyleSheet.create` evaluated once at module
load cannot repaint on a light/dark switch.

### Both locale files or neither

`en.ts` is typed against `he.ts`. A key in one and not the other is a compile error, which is the
point — a missing string should not be discovered at runtime in whichever screen used it.

### The same app runs on the web (for iPhone users)

`npm run web --workspace @fit/mobile` serves it; `npm run deploy:web` exports and publishes it to
https://justfittraining.com, a Cloudflare Worker serving the static export (`wrangler.jsonc`;
`web.output: "single"`, an SPA, hence `not_found_handling: "single-page-application"`). The same
deploy copies the coaches' site (`docs/coach`) to `/coaches/`; never put a static folder at a
path the app routes itself (`/coach` is the AI coach screen). Two modules have no usable web build and are
swapped by `metro.config.js` on web only: `expo-sqlite` → `src/web/sqlite.ts` (sql.js, saved to
IndexedDB, so no COOP/COEP headers are needed, which Safari would make strict) and
`expo-secure-store` → `src/web/secureStore.ts` (localStorage, no biometrics). Anything else
native must not throw on web: catch it, or check `Platform.OS`. Not on web: Bluetooth scale,
watch heart rate, Health Connect, widgets, shortcuts, haptics, screenshot blocking.

Two web-only traps: RN-web's **dev** server drops `direction` from `StyleSheet.create` (the
production build keeps it), so judge anything pinned `direction: 'ltr'` on an export
(`npm run build:web` + `npx expo serve`), not on `expo start`. And JS-driven interpolation
throws on a non-monotonic `inputRange`, where the native driver let it pass.

### Schema changes need a migration, not just a schema edit

`CREATE_SCHEMA_SQL` only runs on a fresh database. Real devices have real workout data, so a new
column or table also needs an entry in `MIGRATIONS` keyed by the version it upgrades **to**, plus
a bump of `SCHEMA_VERSION` and an addition to `resetDb()`'s drop list in `db/index.ts`.

## Testing

The repository layer is written against the `SqlExecutor` seam specifically so tests can run real
SQL against real SQLite (`node:sqlite`) instead of a mock that can only ever agree with the code
under test. Use `createTestExecutor()` from `src/db/testUtils.ts`.

`expo-sqlite` is native and cannot load under vitest — that is why `db/provider.ts` is the only
module allowed to import it.

Before saying anything works:

```bash
npm run typecheck && npm test
```

## What is deliberately absent

- **`expo-updates`** was removed on purpose. On Android's New Architecture any crash left a
  permanently blank Activity with a destroyed React context (expo/expo#41543). Do not reinstall
  it to add OTA updates without re-testing that specific failure.
- ~~**A running clock during a workout.**~~ Reinstated by the 2026 design handoff, which puts
  elapsed time in the workout header at 26/500. The original reasoning still stands — a ticking
  timer pressures people to cut rest short — and it is the reason the clock is *read-only* and
  sits in the header, where nothing is tappable, rather than beside the rest controls. If it
  turns out to change behaviour the way the first version did, `WorkoutHeader` is the one place
  to remove it from.
- **Automatic application of AI output.** Plans and menus render as cards the user reviews. The
  Apply button is the only path that writes to the plan tables.
