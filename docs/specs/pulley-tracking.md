# Spec: Per-pulley tracking for cable exercises

> Status: implemented on branch `pulley-tracking` (local draft — not yet published to an issue tracker)
>
> **Changed 2026-11-28 — pulley pools.** Pulleys are no longer offered per exercise. Every cable
> exercise belongs to one of three pools (`apps/mobile/src/workout/pulleyGroups.ts`): pulldowns,
> cable rows, and every other cable exercise. A pulley made under any member of a pool is offered
> to all of them; the sheet says which pool it is. Only the list is shared: "last time", opening
> sets and each pulley's best set are still read per exercise and per pulley. No schema change —
> `exercise_pulleys.exercise_key` now records where a pulley was made, and the list is read across
> the pool's keys. User story 4 below is superseded by this.

## Problem Statement

I train at several gyms, and each gym has several different cable pulley
stations. The same cable exercise — lat pulldown, seated cable row, cable fly —
produces a completely different weight number on each machine: 50 kg on one
gym's pulldown is not 50 kg on another's. Today the app tracks each exercise by
its name alone, so all of these numbers get mixed into one history. That makes
my "previous set", my pre-filled opening sets, and my sense of progress wrong
and discouraging, because the app compares numbers that were never comparable.

I want to be able to record *which pulley* I used, so that tracking and progress
compare like-with-like — the same machine against the same machine.

## Solution

For cable exercises, the user can define a short list of **pulleys** (named cable
variants) per exercise, and pick one for that exercise while working out. The
chosen pulley is attached to that exercise occurrence in the live session; all of
its sets inherit it. The app then scopes the "previous set" and pre-filled opening
sets to the same pulley, so progress is measured machine-against-machine. Inside
the pulley picker the user can see a small best-set summary per pulley, side by
side, to compare an "easy" pulley against a "hard" one — as labels, never as a
converted number.

The feature is entirely opt-in: an exercise with no pulleys defined behaves
exactly as it does today, and all existing history is untouched. In this first
version it is local-only (nothing syncs to the server or to a coach) and is
offered only on cable exercises, with the data model kept general so it can later
extend to other machine-based exercises.

## Glossary

- **Pulley** — a user-defined, per-exercise variant label representing a specific
  cable machine/station the user trains on (e.g. "Gym A pulldown", "heavy stack").
  It is metadata that qualifies a logged exercise occurrence; it is not a separate
  catalogue exercise.
- **Difficulty** — an optional relative label on a pulley: easy / medium / hard.
  Ordering/comparison aid only; carries no numeric meaning.
- **Exercise occurrence** — one exercise as it appears inside one live workout
  session (the `session_exercises` row), as opposed to the catalogue definition or
  the plan template.
- **No-pulley bucket** — the implicit grouping of all sets logged with no pulley
  selected (including all history from before the feature existed).

## User Stories

1. As a trainee, I want to record which pulley I used for a cable exercise, so that
   my tracking reflects the actual machine I trained on.
2. As a trainee who trains at several gyms, I want a separate pulley per machine, so
   that numbers from different gyms don't get mixed together.
3. As a trainee, I want to define my own pulleys with free-text names, so that I can
   label them however makes sense to me (by gym, by stack weight, by handle).
4. As a trainee, I want each exercise to have its own list of pulleys, so that a
   pulley's relative difficulty can differ per movement.
5. As a trainee, I want to pick a pulley once when I reach an exercise in my workout,
   so that all of that exercise's sets inherit it without re-selecting per set.
6. As a trainee, I want to change the selected pulley at any point during the
   exercise, so that I can correct a wrong choice or switch machines mid-exercise,
   and have the whole exercise occurrence move with it.
7. As a trainee, I want my "previous set" and pre-filled opening sets to come only
   from the same pulley, so that the reference numbers I see are actually comparable.
8. As a trainee starting a brand-new pulley with no history, I want a clean start
   (no pre-fill from another machine), so that I'm never misled by a number from a
   different pulley.
9. As a trainee, I want to mark a pulley's relative difficulty (easy / medium / hard),
   so that I can tell my pulleys apart and order them.
10. As a trainee, I want difficulty to be optional but encouraged, so that I can
    create a pulley quickly with just a name but am nudged to add difficulty.
11. As a trainee, I want to compare my best set on an easy pulley against a hard one
    side by side, so that I understand the gap between machines.
12. As a trainee, I do NOT want the app to convert weights between pulleys into one
    "normalized" number, so that it never pretends two machines are equivalent.
13. As a trainee who hasn't set up any pulleys, I want the app to behave exactly as
    before, so that the feature never gets in my way unless I opt in.
14. As an existing user with months of history, I want all my past sets preserved as
    a "no pulley" bucket, so that turning the feature on changes nothing retroactively.
15. As a trainee, I want to rename a pulley, so that I can fix or improve its label
    without losing its history.
16. As a trainee, I want to archive/remove a pulley I no longer use, so that it stops
    appearing as a choice while its past sets stay in my history.
17. As a trainee, I want the pulley control to appear only on cable exercises for now,
    so that non-cable exercises stay uncluttered.
18. As a trainee, I want to manage pulleys (add / rename / set difficulty / archive)
    right where I pick them, so that I don't have to leave the workout screen for a
    settings page.
19. As a trainee, I want the pulley control to show an inviting "choose/add pulley"
    state on a cable exercise with no pulleys yet, so that discovery is easy without
    being forced.
20. As a Hebrew-speaking trainee, I want the pulley UI fully RTL and translated, so
    that it reads naturally like the rest of the app.
21. As a trainee, I do not expect pulleys to be baked into my saved workout plans, so
    that my plan templates stay clean and I decide the pulley live each session.
22. As a trainee, I want the chosen pulley to persist with the saved workout, so that
    when I look back at a past session I can see which machine I used.
23. As a product owner, I want the underlying data model to be machine-agnostic, so
    that we can later extend pulleys to other machine-based exercises by widening a
    UI filter rather than changing the schema.
24. As a trainee, I accept that in this version pulleys are local to my device and not
    visible to a coach, so that the feature can ship without server work.

## Implementation Decisions

### Data model

- **New per-user, per-exercise pulley-definition table.** Each row is one pulley the
  user has defined for one exercise, with: a stable id, the owning `user_id`, the
  `exercise_key` (the catalogue `nameEn` string used everywhere as the exercise
  identity), a free-text name, an optional difficulty (`easy` | `medium` | `hard` |
  null), an ordering index, and the standard soft-delete / timestamp bookkeeping
  columns used by the other tables. Archive is a soft-delete (`deleted_at`), not a
  hard delete.
- **New nullable `pulley_id` column on the exercise-occurrence table**
  (`session_exercises`). NULL means "no pulley" — the default and the state of all
  pre-existing rows. The pulley is stored at the occurrence grain, not per set:
  sets inherit their exercise's pulley. Changing an occurrence's `pulley_id` moves
  the whole occurrence (all its sets) at once.
- **Pulley lives on the live session, never on the plan template.** The plan tables
  (`plan_day_exercises`) are not touched. Pulley is chosen/changed during the live
  workout only.
- **Schema migration required** (not just a schema edit): a new `MIGRATIONS` entry
  keyed to the next version, a bump of `SCHEMA_VERSION`, the same DDL added to
  `CREATE_SCHEMA_SQL`, and both the new table and the new column added to
  `resetDb()`'s drop/rebuild path. Follows the project's standing migration rule.

### Repository / behaviour

- **New repository functions** (at the existing `SqlExecutor` seam) to: create a
  pulley, list a given exercise's active pulleys, rename a pulley, set its
  difficulty, archive a pulley, assign a pulley to a session-exercise occurrence,
  and return a best-working-set summary per pulley for an exercise.
- **Strict scoping of the reference numbers.** `getPreviousSessionSets` and
  `addOpeningSets` gain a pulley dimension: when an occurrence has a `pulley_id`,
  "previous set" and opening-set pre-fill are drawn only from earlier occurrences of
  the same `exercise_key` with the same `pulley_id`. When it has none, they behave as
  today (the "no pulley" bucket). This composes with the existing `SessionType`
  scoping rather than replacing it.
- **First set on a new pulley has no pre-fill** (clean start). This is intentional
  behaviour, not a missing case.

### UI

- **Pulley chip in the exercise header** on the live workout screen, shown only when
  the exercise's catalogue `equipmentSlug` is in the cable set. For a cable exercise
  with no pulleys yet it shows an inviting "choose/add pulley" affordance; it never
  blocks logging.
- **A single bottom-sheet** serves both selection and management: pick a pulley,
  add a new one (name + optional-but-encouraged difficulty), rename, set difficulty,
  archive, and view a per-pulley best-set summary side by side. No separate settings
  screen.
- **Cable gating is a UI-only filter** by `equipmentSlug`; the data model places no
  restriction on which exercises may carry pulleys. Extending to machine exercises
  later = widening this filter.
- RTL-first, logical properties only, styles as functions of the palette, and strings
  added to **both** `he.ts` and `en.ts` (project hard rules).

### Explicitly deferred technical choices

- **Local-only, no sync.** The new column/table are not added to the sync tables and
  no server migration is made in this version — consistent with the existing
  precedent of deliberately-unsynced columns (e.g. satisfaction/work-seconds).
- **No numeric conversion** between pulleys; difficulty is a label and an ordering
  key only.
- **No changes to the analytics surfaces** (progress charts, the global personal-
  records screen, the monthly review). They continue to group by exercise alone.

## Testing Decisions

- **One seam, the existing repository seam.** Tests run real SQL against real SQLite
  via `createTestExecutor()` (the `SqlExecutor` seam), matching the project's
  standing testing rule and the existing `workouts` / `progression` repository tests
  as prior art. No new seam is introduced; the UI (chip + sheet) is not unit-tested,
  consistent with the rest of the codebase.
- **Tests assert external behaviour, not internals.** Specifically:
  - Creating, listing, renaming, and setting difficulty on pulleys returns the
    expected rows; listing excludes archived pulleys but they remain in storage.
  - Assigning a pulley to an exercise occurrence, then reading it back, round-trips.
  - `getPreviousSessionSets` / `addOpeningSets`: given prior sessions on pulley A and
    pulley B, a new occurrence on pulley A sees only pulley-A history; a new pulley
    with no history sees nothing; an occurrence with NULL pulley sees the no-pulley
    bucket (including legacy rows) and not the pulley-tagged rows.
  - The per-pulley best-set summary returns the correct best working set per pulley.
  - Archiving a pulley preserves the history of occurrences already tagged with it.
  - A fresh DB built from `CREATE_SCHEMA_SQL` and a DB migrated from the previous
    version both end with the same shape (the migration round-trips).
- **Gate before done:** `npm run typecheck && npm test` must pass.

## Out of Scope

- Server sync and coach/trainer visibility of pulleys.
- Pulleys on non-cable (machine, free-weight) exercises — the model supports it, the
  UI does not expose it yet.
- Per-set pulley selection within one exercise occurrence.
- Any numeric conversion / normalized-weight / cross-pulley equivalence.
- Splitting the progress charts, the global personal-records screen, or the monthly
  review by pulley.
- A shared pulley pool reused across exercises (each exercise keeps its own list).
- Reviving the abandoned `locations`/gym concept or writing `workout_sessions.location_id`.

## Further Notes

- Exercises are identified throughout the app by the catalogue `nameEn` string
  (`exercise_key`); the pulley table keys off the same string, so a pulley follows an
  exercise's identity exactly as logged sets do.
- The strict previous-set rule (story 8) is the one piece of intentionally reduced
  convenience: the first session on a new pulley starts empty rather than pre-filling
  from another machine. This is the point of the feature, not a regression.
- The existing `SessionType` (plan-day / session-name) scoping already exists for the
  same "different machine = different number" reason at whole-session granularity;
  pulley scoping is the finer, per-exercise complement and composes with it.
- The future `plan_variants` idea (location-adapted plans) is unrelated and untouched.
