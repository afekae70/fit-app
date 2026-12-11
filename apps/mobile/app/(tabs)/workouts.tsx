/**
 * Active workout screen — the heart of the app.
 *
 * State lives in SQLite, not React: every edit writes through immediately, so closing the app
 * mid-session (or the OS killing it while the phone sits in a pocket between sets) loses
 * nothing. React state is a render cache reloaded from the database after each mutation.
 *
 * The screen is deliberately dumb about set counts. It renders one ExercisePanel per
 * session_exercise row and lets each card manage its own sets — which is what makes 4 sets of
 * chest press and 2 of face pulls fall out naturally rather than needing special handling.
 */

import {
  OLYMPIC_BAR,
  restAfterWarmup,
  restSecondsFor,
  suggestProgression,
  warmupRamp,
  type ProgressionAdvice,
} from '@fit/shared/calculations';
import { ageInYears } from '@fit/shared/calculations';
import { EQUIPMENT_SEED, EXERCISE_SEED, type ExerciseSeed } from '@fit/shared/catalog';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Keyboard,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Pressable } from '../../src/components/Pressable.js';
import { Text, TextInput } from '../../src/components/Text.js';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '../../src/auth/CurrentUserProvider.js';
import { useActionSheet } from '../../src/components/ActionSheetProvider.js';
import type { ExerciseTarget, PreviousSet } from '../../src/components/ExerciseCard.js';
import { FinishedBurst } from '../../src/components/workout/FinishedBurst.js';
import { FinishReviewModal } from '../../src/components/workout/FinishReviewModal.js';
import { loadSessionHistory } from '../../src/db/monthlyReview.js';
import { reviewSession } from '@fit/shared/progress';
import * as SecureStore from 'expo-secure-store';

import { DragReorderList, type DragHandleProps } from '../../src/components/DragReorderList.js';
import { KeyboardSafe } from '../../src/components/KeyboardSafe.js';
import { ExerciseVisual } from '../../src/components/ExerciseVisual.js';
import { ExercisePanel } from '../../src/components/workout/ExercisePanel.js';
import { StationNowCard, type NowStation } from '../../src/components/workout/StationNowCard.js';
import { pulleyGroupKeys, pulleyGroupOf } from '../../src/workout/pulleyGroups.js';
import {
  NumberEntryBar,
  type NumberEntryRequest,
} from '../../src/components/workout/NumberEntryBar.js';
import { useUnit } from '../../src/UnitsProvider.js';
import {
  displayDistanceToMetres,
  displayWeightToKg,
  distanceUnitKey,
  kgToDisplay,
  metresToDisplay,
  weightUnitKey,
} from '../../src/units.js';
import { IntervalRunner } from '../../src/components/workout/IntervalRunner.js';
import { EXTEND_SECONDS, RestBanner } from '../../src/components/workout/RestBanner.js';
import { WorkoutHeader } from '../../src/components/workout/WorkoutHeader.js';
import { PrToast, type PrToastData } from '../../src/components/PrToast.js';
import {
  DEFAULT_REST_SECONDS,
  firstUnfinishedStation,
  isExerciseDone,
  stations,
  swipeTarget,
} from '../../src/workout/derived.js';
import { Banner, EmptyState, SkeletonScreen } from '../../src/components/ui.js';
import { WorkoutHome } from '../../src/components/WorkoutHome.js';
import { useTabBarScroll } from '../../src/components/TabBarScroll.js';
import {
  DEFAULT_HISTORY_PERIOD,
  periodStart,
  type HistoryPeriod,
} from '../../src/workout/historyPeriod.js';
import {
  INITIAL_WORKOUT_PHASE,
  openSessionId,
  shownSummary,
  workoutPhaseReducer,
} from '../../src/workout/workoutPhase.js';
import {
  getPlanDay,
  listPlanDayExercises,
  timingOf,
  type PlanDayTiming,
} from '../../src/db/plans.js';
import { getLatestWeight, getProfile } from '../../src/db/metrics.js';
import type { SqlExecutor } from '../../src/db/executor.js';
import { getExecutor, newId } from '../../src/db/provider.js';
import {
  archivePulley,
  assignPulleyToOccurrence,
  bestSetPerPulley,
  createPulley,
  listActivePulleys,
  renamePulley,
  reshapeOpeningSetsForPulley,
  setPulleyDifficulty,
  type PulleyBest,
  type PulleyDifficulty,
  type PulleyRow,
} from '../../src/db/pulleys.js';
import { PulleySheet } from '../../src/components/workout/PulleySheet.js';
import { isExerciseStalling } from '../../src/db/progression.js';
import { getRepTargets, repTargetFor, type RepTargets } from '../../src/db/repTargets.js';
import { getSessionType, hasType } from '../../src/db/sessionType.js';
import {
  addExerciseToSession,
  addSet as insertSet,
  addSetCopyingPrevious,
  addDropSet,
  addOpeningSets,
  addWarmupSets,
  setSupersetLink,
  finishSession,
  setSessionSatisfaction,
  getActiveSession,
  getPreviousBest,
  getPreviousSessionSets,
  getSessionDetail,
  listSessionSummaries,
  markSetDone,
  removeExerciseFromSession,
  deleteSession,
  removeSet,
  reorderSessionExercise,
  startSession,
  swapSessionExercise,
  updateSet,
  type SessionExerciseWithSets,
  type SessionSummaryRow,
  type SetInput,
} from '../../src/db/workouts.js';
import { healthExportCopy } from '../../src/health/copy.js';
import { exportSessionToHealth } from '../../src/health/sync.js';
import { hapticLight, hapticRecord, hapticSetDone, hapticSuccess } from '../../src/haptics.js';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

import { setWorkoutActive } from '../../src/workout/activeWorkout.js';
import { shouldAutoComplete } from '../../src/workout/autoComplete.js';
import { adoptGhost, ghostsFor } from '../../src/workout/ghost.js';
import { beats, recordSetIndex, type Best } from '../../src/workout/records.js';
import { scrollToReveal, type MeasureRow } from '../../src/workout/revealRow.js';
import { toScreenY, windowTopFor } from '../../src/keyboardInset.js';
import { estimateMaxHeartRate, heartRateZone } from '../../src/workout/heartRate.js';
import {
  startWatchHeartRate,
  stopWatchHeartRate,
  useLiveHeartRate,
} from '../../src/workout/liveHeartRate.js';
import { useSync } from '../../src/sync/SyncProvider.js';
import { createLatestOnly } from '../../src/workout/latestOnly.js';
import { syncWorkoutReminders } from '../../src/reminders/sync.js';
import { useTheme } from '../../src/ThemeProvider.js';
import { fontSize, radius, spacing, type ColorPalette } from '../../src/theme.js';
import { Plus } from 'phosphor-react-native';

/** Held while a workout is open — see the effect that takes it. */
const WORKOUT_AWAKE_TAG = 'workout-open';

const EXERCISE_BY_KEY = new Map<string, ExerciseSeed>(
  EXERCISE_SEED.map((exercise) => [exercise.nameEn, exercise]),
);


/**
 * The ratings worth offering. Ten choices in a sheet is a list nobody reads; 6-10 is the span
 * that actually distinguishes one working set from another, and anything easier than 6 is a
 * warm-up, which this app records as a warm-up.
 */
/** Where the focus/list preference is remembered, alongside the app's other settings. */
const FOCUS_KEY = 'workout-focus-mode';
/** How long a finished exercise stays on screen before focus mode moves to the next one. */
const ADVANCE_DELAY_MS = 650;

const RPE_CHOICES = [6, 7, 8, 9, 10] as const;

export default function WorkoutsScreen() {
  const { confirm, ask, notify } = useActionSheet();
  const { t, i18n } = useTranslation();
  const isHebrew = i18n.language === 'he';
  const insets = useSafeAreaInsets();
  const unit = useUnit();
  const userId = useCurrentUserId();
  const params = useLocalSearchParams<{
    addExercise?: string;
    sessionId?: string;
    swapExerciseId?: string;
  }>();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { onScroll: onTabBarScroll } = useTabBarScroll();

  /*
   * Loading, home, a workout open, the trophy, the summary: one value, see workoutPhase.ts.
   * `sessionId` is read from it and stays set under the trophy, as it always did.
   */
  const [phase, dispatch] = useReducer(workoutPhaseReducer, INITIAL_WORKOUT_PHASE);
  const sessionId = openSessionId(phase);
  // Tell the tab swipe a workout is open, so sideways belongs to the exercises until it ends.
  useEffect(() => {
    setWorkoutActive(sessionId !== null);
    /*
     * And keep the screen on for as long as it is.
     *
     * A phone that locks itself ninety seconds into a rest is a phone you unlock with chalk on
     * your hands, and the rest timer it was showing is gone behind a lock screen. Released the
     * moment the workout ends, and on the way out of the screen.
     */
    if (sessionId !== null) void activateKeepAwakeAsync(WORKOUT_AWAKE_TAG).catch(() => undefined);
    else void deactivateKeepAwake(WORKOUT_AWAKE_TAG).catch(() => undefined);
    // The watch measures for exactly as long as there is a workout to measure. Asking again for a
    // session that was already open is harmless: the watch treats a second start as the first.
    if (sessionId !== null) startWatchHeartRate();
    else stopWatchHeartRate();
    // And re-lay the reminders: today's is withdrawn while a workout is open, and comes back if
    // the session is abandoned rather than finished.
    void (async () => {
      const db = await getExecutor();
      await syncWorkoutReminders(db, userId, {
        title: t('settings.workoutReminderNotification'),
        channel: t('settings.workoutReminderTitle'),
      });
    })();
    return () => {
      void deactivateKeepAwake(WORKOUT_AWAKE_TAG).catch(() => undefined);
    };
  }, [sessionId, userId, t]);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [exercises, setExercises] = useState<SessionExerciseWithSets[]>([]);
  /** Set when this session came from a timed plan day; the screen is then a countdown, not cards. */
  const [timing, setTiming] = useState<PlanDayTiming | null>(null);

  const [targets, setTargets] = useState<Record<string, ExerciseTarget>>({});
  // What the plan says about each exercise in words, by exercise — a coach's instruction.
  const [planNotes, setPlanNotes] = useState<Record<string, string>>({});
  // Keyed by exercise key, like `previous`. Recomputed on reload rather than per render: it is
  // several queries deep and the answer only changes when a session is finished.
  const [stalling, setStalling] = useState<Record<string, boolean>>({});
  // The person's own reps-to-add-weight, the top of the range when the plan gives none.
  const [repTargets, setRepTargets] = useState<RepTargets>({ defaultReps: null, byExercise: {} });
  // The best each exercise had been lifted before this workout: what a set has to beat to be
  // a record. A key that is missing has not been read yet, which is not the same as `null`,
  // "never lifted" — see `recordSetIndex`.
  const [bests, setBests] = useState<Record<string, Best | null>>({});
  // False for a session that is neither planned nor named: there is no other workout of its
  // kind, so every comparison on screen silently widens to all of them. Worth saying out loud
  // rather than letting the numbers quietly mean something else.
  const [typed, setTyped] = useState(true);
  const [bodyWeightKg, setBodyWeightKg] = useState<number | null>(null);
  /** From the birth date on the profile; null without one, and the heart rate then has no zone. */
  const [maxHeartRate, setMaxHeartRate] = useState<number | null>(null);
  const liveHeartRate = useLiveHeartRate(sessionId !== null);
  const { syncNow } = useSync();

  /*
   * The sets as they are right now, for the handlers below.
   *
   * A row was drawn from one snapshot and tapped a second later, by which time a reload may have
   * moved on — a warm-up ramp inserted above it, a set added. The id under the finger is the
   * right one; whether it is currently ticked is a question for the live copy, not for the
   * snapshot the row was painted from.
   */
  const liveExercises = useRef<SessionExerciseWithSets[]>([]);
  liveExercises.current = exercises;
  const liveSet = (setId: string) =>
    liveExercises.current.flatMap((e) => e.sets).find((set) => set.id === setId) ?? null;
  /** Keyed by occurrence id: two cards of one exercise can be on different pulleys. */
  const [previous, setPrevious] = useState<Record<string, PreviousSet[] | null>>({});
  /** Each cable exercise's pulleys, by exercise key. */
  const [pulleys, setPulleys] = useState<Record<string, PulleyRow[]>>({});
  /** Each cable exercise's best working set per pulley id, by exercise key. */
  const [pulleyBests, setPulleyBests] = useState<Record<string, Record<string, PulleyBest>>>({});
  /** The occurrence whose pulley sheet is open. */
  const [pulleySheetFor, setPulleySheetFor] = useState<string | null>(null);
  /** The number being typed in the bar above the keyboard, or null while nothing is. */
  const [entry, setEntry] = useState<NumberEntryRequest | null>(null);
  // For the keyboard listener below, which subscribes once and must not be told to scroll the
  // list for a field that is not in the list.
  const entryOpen = useRef(false);
  entryOpen.current = entry !== null;
  // How to find the row being filled in, where the keyboard's top edge is, and how tall the bar
  // on top of it is — what it takes to keep that row in view.
  const editingRow = useRef<MeasureRow | null>(null);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // `measureInWindow` counts from under the status bar and the keyboard reports from the top of
  // the screen; this is the difference, for toScreenY. See keyboardInset.ts.
  const windowTop = useRef(0);
  windowTop.current = windowTopFor(Platform.OS, insets.top);
  const keyboardEdge = useRef<number | null>(null);
  const entryBarHeight = useRef(0);
  const [sessionName, setSessionName] = useState<string | null>(null);
  const [historyPeriod, setHistoryPeriod] = useState<HistoryPeriod>(DEFAULT_HISTORY_PERIOD);
  const [history, setHistory] = useState<SessionSummaryRow[]>([]);
  const [prToast, setPrToast] = useState<PrToastData | null>(null);
  // Held as an absolute deadline, not a countdown — see RestBanner for why a tick counter drifts
  // and stalls when the phone sleeps mid-set.
  /**
   * One station at a time, or the whole list.
   *
   * Remembered between sessions: a display preference that resets every workout is one the user
   * has to set again every workout.
   */
  const [focus, setFocus] = useState(true);
  const [stationIndex, setStationIndex] = useState<number | null>(null);
  const wasStationDone = useRef(false);

  const [rest, setRest] = useState<{ deadline: number; total: number } | null>(null);
  // A set that already triggered a celebration stays quiet on further edits this session —
  // otherwise nudging the same field twice (even to the same value) would re-fire the toast.
  const celebratedSetIds = useRef<Set<string>>(new Set());

  /**
   * Refresh the history list for the chosen period.
   *
   * No fifty-row cap any more: a period is the limit now, and capping a year of training at its
   * latest fifty sessions would quietly cut the year short. The ceiling left is only a guard.
   */
  const reloadHome = useCallback(async () => {
    const db = await getExecutor();
    const start = periodStart(historyPeriod, new Date());
    setHistory(await listSessionSummaries(db, userId, 2000, start?.toISOString()));
  }, [userId, historyPeriod]);

  /*
   * Re-read the history when the period changes.
   *
   * It used to ride on the focus effect, which re-runs when its callback changes and so happened
   * to cover this — except that effect returns immediately while a session is open, and it is
   * doing a different job: adopting a workout started elsewhere. Choosing "last week" and seeing
   * last year is the kind of bug that comes of a side effect being somebody else's.
   */
  useEffect(() => {
    if (sessionId) return;
    void reloadHome();
  }, [historyPeriod, sessionId, reloadHome]);

  const [homeRefreshing, setHomeRefreshing] = useState(false);
  /**
   * Hold a past workout: edit it, or delete it.
   *
   * Tapping one opens it to be read. Both of the things that change it live here, behind a
   * deliberate press — a list of finished sessions is scrolled far more often than it is edited,
   * and a delete that can be reached by a mis-tap on a scroll is a delete that will happen.
   */
  const openSessionOptions = useCallback(
    (id: string) => {
      void (async () => {
        // Headed by the workout's own name: a menu that says only "the workout" is a menu you
        // have to remember which row you held.
        const held = history.find((session) => session.id === id);
        const choice = await ask({
          title: held?.name?.trim() || t('history.unnamed'),
          actions: [
            { label: t('history.edit') },
            { label: t('history.delete'), destructive: true },
          ],
        });
        if (choice === 0) {
          router.push({ pathname: '/session/[id]', params: { id, mode: 'edit' } });
          return;
        }
        if (choice !== 1) return;
        const ok = await confirm({
          message: t('history.confirmDelete'),
          confirmLabel: t('history.delete'),
        });
        if (!ok) return;
        const db = await getExecutor();
        await deleteSession(db, userId, id);
        await reloadHome();
      })();
    },
    [ask, confirm, t, userId, reloadHome, history],
  );

  const handleHomeRefresh = useCallback(() => {
    setHomeRefreshing(true);
    void reloadHome().finally(() => setHomeRefreshing(false));
  }, [reloadHome]);

  /*
   * Reloads overlap constantly — a tick, a typed number saving, the tab regaining focus — and
   * each is a chain of awaits. Until this, nothing made them land in the order they started, so
   * an older snapshot could arrive last and put the screen back the way it was: tick the second
   * set, watch the first one lose its tick. The data was never wrong; the picture was.
   */
  const latestReload = useRef(createLatestOnly()).current;

  /** Reload the session from SQLite — the database is the source of truth, not component state. */
  const reload = useCallback(
    async (id: string) => {
      const ticket = latestReload.begin();
      const db = await getExecutor();
      const { session, exercises: loaded } = await getSessionDetail(db, id);
      if (!latestReload.isCurrent(ticket)) return loaded;
      setExercises(loaded);
      setStartedAt(session?.started_at ?? null);
      setSessionName(session?.name ?? null);

      // Excluding the current session matters: without it, the sets being typed right now would
      // come back as their own "last time" the instant they are saved.
      // What kind of workout this is, resolved once. Every "last time" and every stall verdict
      // below is scoped to sessions of the same kind, so a push day is not answered for by the
      // last leg day.
      const type = await getSessionType(db, id);
      setTyped(hasType(type));
      // The latest weigh-in, which is half of the calorie estimate on a cardio effort.
      setBodyWeightKg((await getLatestWeight(db, userId))?.weight_kg ?? null);
      // And the age, which is what turns a heart rate into a training zone.
      const birthDate = (await getProfile(db, userId))?.birth_date ?? null;
      const birth = birthDate ? new Date(birthDate) : null;
      setMaxHeartRate(
        birth && !Number.isNaN(birth.getTime()) ? estimateMaxHeartRate(ageInYears(birth)) : null,
      );

      const nextPrevious: Record<string, PreviousSet[] | null> = {};
      const nextPulleys: Record<string, PulleyRow[]> = {};
      const nextPulleyBests: Record<string, Record<string, PulleyBest>> = {};
      const nextStalling: Record<string, boolean> = {};
      const nextBests: Record<string, Best | null> = {};
      for (const exercise of loaded) {
        const sets = await getPreviousSessionSets(
          db,
          userId,
          exercise.exercise_key,
          id,
          type,
          exercise.pulley_id ?? null,
        );
        nextPrevious[exercise.id] = sets.length > 0 ? sets : null;
        // The chip is offered on cable exercises only, and the list it opens is the exercise's
        // whole pool (pulldowns, cable rows, other cables): see workout/pulleyGroups.ts.
        const pulleyGroup = pulleyGroupOf(EXERCISE_BY_KEY.get(exercise.exercise_key));
        if (pulleyGroup) {
          nextPulleys[exercise.exercise_key] ??= await listActivePulleys(
            db,
            userId,
            pulleyGroupKeys(pulleyGroup),
          );
          nextPulleyBests[exercise.exercise_key] ??= await bestSetPerPulley(
            db,
            userId,
            exercise.exercise_key,
          );
        }
        // Across every kind of workout, unlike "last time": a record is a record whichever
        // day it was set on. This workout's own sets are left out, or each would only ever
        // tie with itself.
        const best = await getPreviousBest(db, userId, exercise.exercise_key, id);
        nextBests[exercise.exercise_key] = best
          ? { weightKg: best.weight_kg, reps: best.reps }
          : null;
        // Same exclusion, same reason: today's half-finished sets must not be weighed against
        // themselves when deciding whether this lift has stopped moving.
        nextStalling[exercise.exercise_key] = await isExerciseStalling(
          db,
          userId,
          exercise.exercise_key,
          id,
          type,
        );
      }
      const nextRepTargets = await getRepTargets(db, userId);
      if (!latestReload.isCurrent(ticket)) return loaded;
      setRepTargets(nextRepTargets);
      setPrevious(nextPrevious);
      setPulleys(nextPulleys);
      setPulleyBests(nextPulleyBests);
      setStalling(nextStalling);
      setBests(nextBests);

      // Targets exist only for a session started from a plan day. A freestyle session leaves this
      // empty and the cards simply show no target badge.
      const nextTargets: Record<string, ExerciseTarget> = {};
      const nextNotes: Record<string, string> = {};
      // Read from the plan day each time rather than copied onto the session: changing a day's
      // timing between workouts should change the next one, and there is nothing to migrate when
      // it does.
      const planDay = session?.plan_day_id ? await getPlanDay(db, session.plan_day_id) : null;
      setTiming(planDay ? timingOf(planDay) : null);
      if (session?.plan_day_id) {
        for (const prescription of await listPlanDayExercises(db, session.plan_day_id)) {
          nextTargets[prescription.exercise_key] = {
            target_sets: prescription.target_sets,
            target_reps_min: prescription.target_reps_min,
            target_reps_max: prescription.target_reps_max,
          };
          if (prescription.notes) nextNotes[prescription.exercise_key] = prescription.notes;
        }
      }
      if (!latestReload.isCurrent(ticket)) return loaded;
      setTargets(nextTargets);
      setPlanNotes(nextNotes);
      return loaded;
    },
    [userId, latestReload],
  );

  /*
   * On focus, pick up whatever happened while this tab was in the background.
   *
   * Two different things arrive here. A session may have been STARTED elsewhere — the Today
   * card and the Plan screen both create one and then navigate here — and a session may have
   * been DELETED on the detail screen, which sits above this tab.
   *
   * Checking for an active session is the half that was missing. Tabs stay mounted, and the
   * resume logic below runs only on mount, so a session created after that was never adopted:
   * the tab kept showing the idle home list with the freshly created workout sitting in its
   * history, which reads as Start having opened and immediately closed a workout.
   *
   * Skipped entirely while a session is already on screen — the user is typing into it, and the
   * detours that happen then (the exercise picker) reload it themselves.
   */
  useFocusEffect(
    useCallback(() => {
      if (sessionId) return;
      let cancelled = false;
      void (async () => {
        const db = await getExecutor();
        const active = await getActiveSession(db, userId);
        if (cancelled) return;

        if (active) {
          await reload(active.id);
          if (!cancelled) dispatch({ type: 'ADOPTED', sessionId: active.id });
          return;
        }
        await reloadHome();
      })();
      return () => {
        cancelled = true;
      };
    }, [sessionId, userId, reload, reloadHome]),
  );

  // Resume whatever session was left open — being backgrounded mid-workout is the normal
  // case here, not an edge case.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const db = await getExecutor();
      const active = await getActiveSession(db, userId);
      if (cancelled) return;
      if (active) {
        await reload(active.id);
        if (!cancelled) dispatch({ type: 'ADOPTED', sessionId: active.id });
      } else {
        await reloadHome();
        if (!cancelled) dispatch({ type: 'LOADED' });
      }
    })();
    return () => {
      cancelled = true;
    };
    // `userId` is covered transitively: both callbacks are memoised on it, so a change of
    // account already produces new identities here and re-runs this effect. The rule cannot see
    // through a useCallback to know that.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, reloadHome]);

  /*
   * The picker navigates back with an exercise name in params, and possibly the id of an
   * exercise to replace.
   *
   * The ref guards against the effect re-firing on an unrelated re-render and acting twice. It
   * keys on the id as well as the name, because swapping an exercise for one already used
   * elsewhere in the session is ordinary, and a name-only guard would silently ignore it.
   */
  const handledParam = useRef<string | null>(null);
  useEffect(() => {
    const key = params.addExercise;
    const swapId = params.swapExerciseId || null;
    if (!key || !sessionId) return;

    const token = `${swapId ?? 'add'}:${key}`;
    if (handledParam.current === token) return;
    handledParam.current = token;

    void (async () => {
      const db = await getExecutor();
      if (swapId) {
        await swapSessionExercise(db, newId, swapId, key);
      } else {
        const exerciseId = await addExerciseToSession(db, newId, sessionId, key);
        // The sets it had last time, blank — warm-up included and already marked — which is
        // what a workout started from a plan does for every exercise in it. The first time
        // there is nothing to mirror and this is one blank set: an exercise with zero sets is
        // never what the user wanted, and it saves a tap on the overwhelmingly common path.
        // A walk or a ride always gets the one row; its card reads the first row as the effort.
        await addOpeningSets(db, userId, newId, sessionId, exerciseId, key, {
          sameType: await getSessionType(db, sessionId),
          fromLastTime: EXERCISE_BY_KEY.get(key)?.loadType !== 'cardio',
        });
      }
      await reload(sessionId);
      router.setParams({ addExercise: '', swapExerciseId: '' });
    })();
  }, [params.addExercise, params.swapExerciseId, sessionId, userId, reload]);

  const begin = async () => {
    const db = await getExecutor();
    const id = await startSession(db, userId, newId);
    dispatch({ type: 'STARTED', sessionId: id });
    handledParam.current = null;
    celebratedSetIds.current.clear();
    await reload(id);
  };

  const closeOut = useCallback(async () => {
    setStartedAt(null);
    setSessionName(null);
    setExercises([]);
    handledParam.current = null;
    celebratedSetIds.current.clear();
    setPrToast(null);
    setRest(null);
    await reloadHome();
  }, [reloadHome]);

  /**
   * Finish, and save without asking.
   *
   * There used to be a sheet here: save or cancel, a name, an effort rating. Nobody cancels a
   * workout they just did, and both the name and the rating can be set afterwards from the
   * session itself — three questions between the last set and the feeling of having finished.
   * The session is written here, and `FinishedBurst` plays over it while the screen moves on.
   */
  const finishNow = () => {
    // Only from a workout being trained: a second tap while the first saves lands in
    // `finishing` and is ignored there too.
    if (phase.kind !== 'active') return;
    const sessionId = phase.sessionId;
    dispatch({ type: 'FINISH_TAPPED' });
    const order = exercises.map((exercise) => exercise.exercise_key);
    void (async () => {
      const db = await getExecutor();
      await finishSession(db, userId, sessionId, { sessionRpe: null });
      void hapticSuccess();
      // The summary that follows the trophy. Read now, while the trophy plays, so it is ready
      // when the trophy goes. A failure here costs the summary and nothing else: the workout
      // is already saved, and its own page still has the full one.
      try {
        const review = reviewSession(
          await loadSessionHistory(db, userId, sessionId),
          sessionId,
          order,
        );
        dispatch({
          type: 'REVIEW_READY',
          sessionId,
          review: review.exercises.length > 0 ? review : null,
        });
      } catch {
        dispatch({ type: 'REVIEW_READY', sessionId, review: null });
      }
      // To the cloud now, not the next time the app happens to be opened. Sync otherwise waits
      // for the app to come back to the front, and the moment after a workout is exactly when
      // it is put away — so the newest hour of training was the one thing that existed only on
      // the phone. Unawaited: it reports for itself, and the trophy does not wait on a network.
      void syncNow();
      // Out to Health Connect, and from there into Samsung Health and anything else reading it.
      // Deliberately unawaited and allowed to fail: the workout is saved either way, and the
      // trophy is not the place to find out that another app was not listening.
      void exportSessionToHealth(db, userId, sessionId, healthExportCopy(t)).catch(() => undefined);
    })();
  };

  /** The trophy has had its couple of seconds; leave the session behind. */
  const finishDone = useCallback(() => {
    dispatch({ type: 'TROPHY_DONE' });
    void closeOut();
  }, [closeOut]);

  const addSet = useCallback(
    (sessionExerciseId: string) => {
      void (async () => {
        const db = await getExecutor();
        await addSetCopyingPrevious(db, newId, sessionExerciseId);
        if (sessionId) await reload(sessionId);
      })();
    },
    [sessionId, reload],
  );

  /**
   * Start the rest that follows a set.
   *
   * Its own function because a set is now ticked two ways — by the tick, and by typing the numbers
   * that say it was done — and both have to be followed by exactly the same rest.
   */
  const startRestAfter = useCallback(
    (setId: string) => {
      // How long depends on what was just lifted. Ninety seconds after everything was too little
      // after squats and nearly double what a curl needs, so it was wrong nearly always, in both
      // directions at once.
      const owner = exercises.find((ex) => ex.sets.some((s) => s.id === setId));
      const set = owner?.sets.find((s) => s.id === setId);
      const seed = owner ? EXERCISE_BY_KEY.get(owner.exercise_key) : undefined;
      // Inside a superset the next exercise is the rest — stopping to watch a timer between the
      // two halves is the one thing a superset exists to avoid. Rest comes after the last member.
      const insideSuperset = owner?.superset_with_next === 1;
      // A drop set follows immediately, lighter — waiting between the two is the one thing a
      // drop set exists to avoid, exactly as with a superset one level up.
      const position = owner?.sets.findIndex((s) => s.id === setId) ?? -1;
      const nextIsDrop = position >= 0 && owner?.sets[position + 1]?.is_drop === 1;
      const seconds =
        insideSuperset || nextIsDrop
          ? 0
          : set?.is_warmup === 1
            ? restAfterWarmup()
            : restSecondsFor(seed?.movementPattern);

      setRest(seconds > 0 ? { deadline: Date.now() + seconds * 1000, total: seconds } : null);
    },
    [exercises],
  );

  const toggleDone = useCallback(
    (setId: string, done: boolean) => {
      if (done) hapticLight();
      void (async () => {
        const db = await getExecutor();
        await markSetDone(db, setId, done);
        if (sessionId) await reload(sessionId);
      })();
      // Only ticking starts a rest; unticking a set is a correction, not the end of a set.
      if (done) startRestAfter(setId);
      else setRest(null);
    },
    [sessionId, reload, startRestAfter],
  );

  /**
   * A timed exercise ran its course: record it as a set carrying its duration.
   *
   * Fills the first open set the plan created before adding one, so a timed day started from a
   * plan does not end up with an empty set beside every logged one. Not a tick of the done box in
   * the usual sense — no rest timer is started, because in a timed workout the rest is already
   * part of the countdown.
   */
  const logTimedWork = useCallback(
    (index: number) => {
      const exercise = exercises[index];
      if (!exercise || !timing || !sessionId) return;
      void (async () => {
        const db = await getExecutor();
        const open = exercise.sets.find((set) => set.done_at === null && set.is_warmup === 0);
        let setId: string;
        if (open) {
          await updateSet(db, open.id, { durationSeconds: timing.workSeconds });
          setId = open.id;
        } else {
          setId = await insertSet(db, newId, exercise.id, { durationSeconds: timing.workSeconds });
        }
        await markSetDone(db, setId, true);
        await reload(sessionId);
      })();
    },
    [exercises, timing, sessionId, reload],
  );

  const deleteSet = useCallback(
    (setId: string) => {
      void (async () => {
        const db = await getExecutor();
        await removeSet(db, setId);
        if (sessionId) await reload(sessionId);
      })();
    },
    [sessionId, reload],
  );

  /**
   * The "− set" button: take the last set off.
   *
   * A set not yet done goes at once — it was only a plan. A done one is a record of work, so it
   * is asked about first rather than lost to a stray tap.
   */
  const removeLastSet = useCallback(
    (exercise: SessionExerciseWithSets) => {
      const last = exercise.sets[exercise.sets.length - 1];
      if (!last) return;
      void (async () => {
        if (last.done_at !== null) {
          const ok = await confirm({
            message: t('workout.confirmRemoveDoneSet'),
            confirmLabel: t('workout.removeSet'),
          });
          if (!ok) return;
        }
        void hapticLight();
        deleteSet(last.id);
      })();
    },
    [confirm, t, deleteSet],
  );

  /** Which muscles an exercise works, and on what — the "muscles" button. */
  const showMuscles = useCallback(
    (seed: ExerciseSeed) => {
      const equipment = EQUIPMENT_SEED.find((item) => item.slug === seed.equipmentSlug);
      const lines = [
        `${t('workout.primaryMuscle')}: ${t(`muscle.${seed.primaryMuscle}`)}`,
        seed.secondaryMuscles && seed.secondaryMuscles.length > 0
          ? `${t('workout.secondaryMuscles')}: ${seed.secondaryMuscles
              .map((muscle) => t(`muscle.${muscle}`))
              .join(', ')}`
          : null,
        equipment
          ? `${t('workout.equipment')}: ${isHebrew ? equipment.nameHe : equipment.nameEn}`
          : null,
      ].filter((line): line is string => line !== null);
      void notify({ title: isHebrew ? seed.nameHe : seed.nameEn, message: lines.join('\n') });
    },
    [notify, t, isHebrew],
  );

  const patchSet = useCallback(
    // Typed as SetInput, not Record<string, …>. A loose index signature is what let
    // `{ weight_kg: … }` compile here while updateSet reads `weightKg` — the write was silently
    // dropped and the weight simply never changed on screen.
    //
    // `complete` ticks the set as part of the same edit: the numbers and the tick are written one
    // after the other and the screen reloads once, after both. Two separate writes would each
    // reload, and a reload that lands between them is the one that used to make a tick vanish.
    //
    // `felt` says the tick has already been answered in the hand: the row buzzes for its own
    // tick, and a second buzz from here would make one set feel like two.
    (
      setId: string,
      patch: SetInput,
      { complete = false, felt = false }: { complete?: boolean; felt?: boolean } = {},
    ) => {
      if (complete) {
        if (!felt) void hapticSetDone();
        startRestAfter(setId);
      }
      void (async () => {
        const db = await getExecutor();
        await updateSet(db, setId, patch);
        if (complete) await markSetDone(db, setId, true);
        if (!sessionId) return;
        const loaded = await reload(sessionId);

        // Only a weight/reps edit on a working set can be a PR — skip the warmup toggle, set
        // add/remove, and edits already celebrated once this session.
        if (typeof patch.weightKg !== 'number' && typeof patch.reps !== 'number') return;
        const exercise = loaded.find((ex) => ex.sets.some((s) => s.id === setId));
        const set = exercise?.sets.find((s) => s.id === setId);
        if (
          !exercise ||
          !set ||
          set.is_warmup === 1 ||
          set.weight_kg === null ||
          set.reps === null ||
          celebratedSetIds.current.has(setId)
        ) {
          return;
        }

        const best = await getPreviousBest(db, userId, exercise.exercise_key, sessionId);
        // The same rule that decides which row keeps the trophy, so the two cannot disagree.
        const isPr = beats(
          { weightKg: set.weight_kg, reps: set.reps },
          best ? { weightKg: best.weight_kg, reps: best.reps } : null,
        );
        if (!isPr) return;

        celebratedSetIds.current.add(setId);
        hapticRecord();
        const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
        setPrToast({
          exerciseLabel: seed ? (isHebrew ? seed.nameHe : seed.nameEn) : exercise.exercise_key,
          weightKg: set.weight_kg,
          reps: set.reps,
        });
      })();
    },
    [sessionId, reload, userId, isHebrew, startRestAfter],
  );

  /**
   * Move an exercise one place up or down the running session.
   *
   * Reorders this workout only. The plan it came from is left alone on purpose: swapping two
   * lifts because a rack is busy today should not rewrite what you intend to do every week.
   */
  const moveExercise = useCallback(
    (fromIndex: number, toIndex: number) => {
      const exercise = exercises[fromIndex];
      if (!sessionId || !exercise) return;
      void hapticSuccess();
      void (async () => {
        const db = await getExecutor();
        await reorderSessionExercise(db, sessionId, exercise.id, toIndex);
        await reload(sessionId);
      })();
    },
    [sessionId, exercises, reload],
  );

  /*
   * Scrolling is frozen while a card is in the air, and driven from the drag instead.
   *
   * Both halves are needed. Leaving the ScrollView live means the list slides under a card that
   * is already following the finger, and the two motions add up to something nobody aimed. But
   * only a couple of exercise cards fit on screen at once, so with no scrolling at all a card
   * could never reach a position that is currently off screen — which is most of them.
   */
  const [dragging, setDragging] = useState(false);
  const scrollRef = useRef<ScrollView | null>(null);
  const scrollY = useRef(0);
  /** Where the list sits in the window — below the fixed masthead, not at the top of the screen. */
  const viewport = useRef({ top: 0, height: 0 });

  /**
   * Move the set being filled in clear of the keyboard and the bar above it.
   *
   * Asks the row where it is *now* and scrolls by exactly what hides it. Measuring at the moment
   * of scrolling is what makes this safe to call more than once: a row already in view measures
   * as clear and the list stays where it is, and a scroll that was cut short — because the list
   * had not yet shrunk for the keyboard — is simply finished by the next call.
   */
  const revealEditingRow = useCallback(() => {
    const measure = editingRow.current;
    const top = keyboardEdge.current;
    if (!measure || top === null) return;

    measure((row) => {
      const by = scrollToReveal({
        row: { y: toScreenY(row.y, windowTop.current), height: row.height },
        keyboardTop: top,
        // Before the bar has laid out, its usual height: better a few pixels out than the row
        // left half under it.
        barHeight: entryBarHeight.current || 96,
        margin: spacing.md,
      });
      if (by > 0) scrollRef.current?.scrollTo({ y: scrollY.current + by, animated: true });
    });
  }, []);

  /*
   * Keep the row being typed into above the keyboard.
   *
   * On current Android the keyboard is drawn over the app rather than shrinking it, so a set
   * near the bottom of the page was covered by the very keys being used on it. KeyboardSafe
   * gives the page the room; this scrolls just far enough that the field clears the keys.
   */
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) => {
      keyboardEdge.current = event.endCoordinates.screenY;
      // The number bar docks itself above the keys, so the field being typed into needs no help.
      // What needs moving is the row it belongs to. Deliberately not done by measuring the bar:
      // at this moment it is still at the foot of the screen — the keyboard reports in before the
      // padding that lifts the bar is applied — and scrolling by that false overlap once threw
      // the list a keyboard's height up the page.
      //
      // Nor done right now. The list can only scroll far enough once it has shrunk to make room
      // for the keyboard, and it shrinks a layout pass after this report: scrolling here is
      // clamped short. The scroll view's own onLayout reveals the row at the moment it shrinks;
      // this is the fallback for a keyboard that changed nothing about the list's size.
      if (entryOpen.current) {
        if (revealTimer.current) clearTimeout(revealTimer.current);
        revealTimer.current = setTimeout(revealEditingRow, 300);
        return;
      }
      const field = TextInput.State.currentlyFocusedInput();
      if (!field) return;
      const keyboardTop = event.endCoordinates.screenY;
      field.measureInWindow((_x, y, _width, height) => {
        const overlap = toScreenY(y, windowTop.current) + height + spacing.xl - keyboardTop;
        if (overlap <= 0) return;
        scrollY.current += overlap;
        scrollRef.current?.scrollTo({ y: scrollY.current, animated: true });
      });
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      keyboardEdge.current = null;
    });
    return () => {
      shown.remove();
      hidden.remove();
      if (revealTimer.current) clearTimeout(revealTimer.current);
    };
  }, [revealEditingRow]);

  const autoScroll = useCallback((screenY: number) => {
    const { top, height } = viewport.current;
    if (height <= 0) return;

    // A band at each edge, and a speed that grows the deeper into it the finger goes — a fixed
    // step is either too slow to be worth it or too fast to aim with.
    const EDGE = 110;
    // Halved from the first attempt, which overshot: the list ran away faster than the eye
    // could pick a landing spot, so aiming meant backing off the edge and creeping in again.
    const MAX_STEP = 11;
    // Measured from the list's own edges. The finger arrives in screen coordinates, and since the
    // masthead was fixed above every screen, taking the screen's top as the list's top put the
    // upper scroll band under the masthead, out of a dragging finger's reach.
    const fromTop = screenY - top - EDGE;
    const fromBottom = screenY - (top + height - EDGE);

    let step = 0;
    if (fromTop < 0) step = Math.max(-MAX_STEP, (fromTop / EDGE) * MAX_STEP);
    else if (fromBottom > 0) step = Math.min(MAX_STEP, (fromBottom / EDGE) * MAX_STEP);
    if (step === 0) return;

    scrollY.current = Math.max(0, scrollY.current + step);
    scrollRef.current?.scrollTo({ y: scrollY.current, animated: false });
  }, []);

  const dropExercise = useCallback(
    (sessionExerciseId: string) => {
      void (async () => {
        const ok = await confirm({
          message: t('workout.confirmRemoveExercise'),
          confirmLabel: t('common.remove'),
        });
        if (!ok) return;
        const db = await getExecutor();
        await removeExerciseFromSession(db, sessionExerciseId);
        if (sessionId) await reload(sessionId);
      })();
    },
    [sessionId, reload, t, confirm],
  );

  /** How the exercise is done, as a sheet over the workout so the session stays behind it. */
  const openGuide = useCallback((exerciseKey: string) => {
    router.push({ pathname: '/exercise-guide/[key]', params: { key: exerciseKey } });
  }, []);

  /**
   * The exercise menu: how it is done, swap it out, or take it out.
   *
   * Both live behind one button because they answer the same question — this exercise is not
   * what is happening — differently. Swapping leads: it is the one that keeps the work, and the
   * one someone mid-workout is far more likely to want.
   */
  const openExerciseOptions = useCallback(
    (sessionExerciseId: string, exerciseLabel: string) => {
      const index = exercises.findIndex((ex) => ex.id === sessionExerciseId);
      const linked = exercises[index]?.superset_with_next === 1;
      // The last exercise has nothing to link to, so the action is not offered rather than
      // offered and refused.
      const canLink = index >= 0 && index < exercises.length - 1;

      void (async () => {
        const choice = await ask({
          title: exerciseLabel,
          actions: [
            { label: t('workout.howToShort') },
            { label: t('workout.swapExercise') },
            ...(canLink
              ? [{ label: t(linked ? 'workout.unlinkSuperset' : 'workout.linkSuperset') }]
              : []),
            { label: t('workout.removeExercise'), destructive: true },
          ],
        });
        if (choice === 0) {
          const key = exercises[index]?.exercise_key;
          if (key) openGuide(key);
        } else if (choice === 1) {
          router.push({
            pathname: '/exercise-picker',
            params: { sessionId, swapExerciseId: sessionExerciseId },
          });
        } else if (canLink && choice === 2) {
          const db = await getExecutor();
          await setSupersetLink(db, sessionExerciseId, !linked);
          if (sessionId) await reload(sessionId);
        } else if (choice === (canLink ? 3 : 2)) {
          dropExercise(sessionExerciseId);
        }
      })();
    },
    [sessionId, t, dropExercise, ask, exercises, reload, openGuide],
  );

  /**
   * Build a ramp toward the first working set and put it in front.
   *
   * The weight comes from the first set that is not already a warm-up, which is what the
   * session is actually building toward — its own number, or while it is still empty the one it
   * shows from last time. The card works that out, since it is the one drawing it. A bar-loaded
   * lift ramps against the bare bar as its floor; anything else has no bar to fall back on and
   * ramps in plain increments.
   */
  const addWarmup = useCallback(
    (sessionExerciseId: string, onBarbell: boolean, working: number | null) => {
      if (!sessionId || !working) return;

      const ramp = warmupRamp(working, { bar: onBarbell ? OLYMPIC_BAR : null });
      if (ramp.length === 0) return;

      void hapticLight();
      void (async () => {
        const db = await getExecutor();
        await addWarmupSets(
          db,
          newId,
          sessionExerciseId,
          ramp.map((set) => ({ weightKg: set.weight, reps: set.reps })),
        );
        await reload(sessionId);
      })();
    },
    [sessionId, reload],
  );

  /**
   * Write a suggestion into the sets it is about.
   *
   * Only sets that are not ticked off. A finished set is a record of what was lifted, and
   * overwriting it would turn a suggestion into a falsified history — the one thing this screen
   * must never do. Warm-ups are left alone for the same reason they are excluded from volume:
   * the ramp is not the work the suggestion is about.
   */
  const applyAdvice = useCallback(
    (sessionExerciseId: string, advice: ProgressionAdvice) => {
      const exercise = exercises.find((e) => e.id === sessionExerciseId);
      if (!exercise) return;

      const open = exercise.sets.filter((set) => set.done_at === null && set.is_warmup === 0);
      if (open.length === 0) return;

      void hapticLight();
      void (async () => {
        const db = await getExecutor();
        // Written straight through rather than via `patchSet`, which reloads the session and
        // checks for a personal record on every call. Looping that would race several reloads
        // against each other and, worse, celebrate a PR for a weight nobody has lifted yet — a
        // suggestion is a number in a field, and the record is earned when the set is ticked.
        for (const set of open) {
          await updateSet(db, set.id, { weightKg: advice.weightKg, reps: advice.reps });
        }
        if (sessionId) await reload(sessionId);
      })();
    },
    [exercises, sessionId, reload],
  );

  /**
   * What last session says to do today, per exercise.
   *
   * Computed from the same three things the card already shows — last session's sets, the plan's
   * range, and whether the lift has stopped moving — so the suggestion can never disagree with
   * the numbers printed beside it.
   */
  const advice = useMemo(() => {
    const out: Record<string, ProgressionAdvice | null> = {};
    for (const exercise of exercises) {
      const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
      const last = previous[exercise.id];
      if (!seed || !last) {
        out[exercise.id] = null;
        continue;
      }
      const prescription = targets[exercise.exercise_key];
      out[exercise.id] = suggestProgression({
        // Warm-ups are not the work; ramping toward 80 says nothing about whether 80 was earned.
        lastSets: last
          .filter((set) => set.is_warmup === 0)
          .map((set) => ({ weightKg: set.weight_kg, reps: set.reps, rpe: set.rpe })),
        repsMin: prescription?.target_reps_min,
        repsMax: prescription?.target_reps_max ?? repTargetFor(repTargets, exercise.exercise_key),
        movementPattern: seed.movementPattern,
        loadType: seed.loadType,
        isStalling: stalling[exercise.exercise_key] ?? false,
      });
    }
    return out;
  }, [exercises, previous, targets, stalling, repTargets]);

  /**
   * One set's menu: change what it counts as, or take it out.
   *
   * Mirrors `openExerciseOptions` one level down. Both actions used to be invisible gestures on
   * a 30px chip — a tap that flipped the warm-up flag and a long press that deleted — and
   * deleting a set you added by mistake should not have been the more hidden of the two.
   */
  const openSetOptions = useCallback(
    (sessionExerciseId: string, setIndex: number) => {
      const exercise = exercises.find((e) => e.id === sessionExerciseId);
      const set = exercise?.sets[setIndex];
      if (!set) return;

      void (async () => {
        const choice = await ask({
          title: `${t('workout.setNumber')} ${setIndex + 1}`,
          actions: [
            { label: t(set.is_warmup === 1 ? 'workout.markAsWorking' : 'workout.markAsWarmup') },
            { label: t('workout.rateEffort') },
            { label: t(set.to_failure === 1 ? 'workout.clearToFailure' : 'workout.markToFailure') },
            { label: t('workout.addDropSet') },
            { label: t('workout.removeSet'), destructive: true },
          ],
        });

        if (choice === 0) patchSet(set.id, { isWarmup: set.is_warmup === 0 });
        else if (choice === 1) {
          // A second sheet rather than ten rows in the first: 6 to 10 is the range that carries
          // meaning — below 6 a set is a warm-up, and the app already has a word for that.
          const rated = await ask({
            title: t('workout.rateEffort'),
            message: t('workout.rateEffortHint'),
            actions: [
              ...RPE_CHOICES.map((value) => ({ label: t(`workout.rpe${value}`) })),
              { label: t('workout.rpeClear') },
            ],
          });
          if (rated === null) return;
          const value = RPE_CHOICES[rated] ?? null;
          patchSet(set.id, { rpe: value });
        } else if (choice === 2) patchSet(set.id, { toFailure: set.to_failure === 0 });
        else if (choice === 3) {
          // Starts at the parent's numbers rather than guessing a percentage: how far to drop is
          // a training decision, and the fields are right there to change.
          const db = await getExecutor();
          await addDropSet(db, newId, set.id, { weightKg: set.weight_kg, reps: set.reps });
          if (sessionId) await reload(sessionId);
        } else if (choice === 4) deleteSet(set.id);
      })();
    },
    [exercises, ask, t, patchSet, deleteSet, sessionId, reload],
  );

  const groups = useMemo(
    () => stations(exercises.map((exercise) => exercise.superset_with_next === 1)),
    [exercises],
  );
  const exerciseDone = useMemo(
    () =>
      exercises.map((exercise) =>
        isExerciseDone(
          exercise.sets.map((set) => ({
            done: set.done_at !== null,
            isWarmup: set.is_warmup === 1,
          })),
        ),
      ),
    [exercises],
  );

  const autoStation = firstUnfinishedStation(groups, exerciseDone);
  // Clamped: removing an exercise can leave a manual index pointing past the end.
  const activeStation = Math.max(
    0,
    Math.min(stationIndex ?? autoStation ?? groups.length - 1, groups.length - 1),
  );

  /**
   * Move on when the station in front of you becomes finished — not merely because it is.
   *
   * The difference matters: stepping back to a finished exercise to add a set or fix a number
   * would otherwise bounce straight forward again, which makes going back impossible.
   */
  useEffect(() => {
    if (!focus || groups.length === 0) return;
    const done = groups[activeStation]?.every((index) => exerciseDone[index]) ?? false;
    const justFinished = done && !wasStationDone.current;
    wasStationDone.current = done;
    if (!justFinished) return;
    const next = firstUnfinishedStation(groups, exerciseDone);
    if (next === null || next === activeStation) return;
    // A beat on the finished card first, so the last tick is seen landing before the workout
    // moves on; straight away read as the set being swallowed.
    const timer = setTimeout(() => setStationIndex(next), ADVANCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [focus, groups, exerciseDone, activeStation]);

  /** Navigating by hand records the target as already seen, so it is not skipped past. */
  const goToStation = useCallback(
    (index: number) => {
      void hapticLight();
      wasStationDone.current = groups[index]?.every((i) => exerciseDone[i]) ?? false;
      setStationIndex(index);
    },
    [groups, exerciseDone],
  );

  /* ------------------------------------------------------------------ swiping */

  /**
   * The stations laid out as a filmstrip that runs left to right, dragged with a finger.
   *
   * Left to right in every language, deliberately, and the layout is pinned with `direction:
   * 'ltr'` so it does not mirror into Hebrew. A workout is a sequence in time, not a sentence:
   * the exercise after this one is the one to the right, the same way a video scrubs forward to
   * the right no matter what language its subtitles are in. Mirroring it meant "next" pointed
   * one way in the arrows and the other way under the thumb.
   *
   * The card follows the finger, so the direction never has to be learned — whichever way it is
   * dragged, the next exercise comes into view from the side it is being pulled from.
   */
  const { width: windowWidth } = useWindowDimensions();
  const slideX = useRef(new Animated.Value(0)).current;

  /*
   * The gesture is built once, so everything it reads has to come through a ref: handlers
   * created on mount would otherwise answer with the station that was current on mount.
   */
  const swipeState = useRef({ station: 0, count: 0, width: 0, go: (_index: number) => {} });
  swipeState.current.station = activeStation;
  swipeState.current.count = groups.length;
  swipeState.current.width = windowWidth;
  swipeState.current.go = goToStation;

  const swipeStation = useRef(
    PanResponder.create({
      /*
       * Claimed in the capture phase, and only for a decidedly horizontal drag.
       *
       * The card is full of things that want the touch first — weight and rep fields, the done
       * checkbox — and in the bubble phase they would each have taken it before this ever ran.
       * The thresholds are what keep taps and the vertical scroll out: 18px of travel, and more
       * than twice as much sideways as up.
       */
      onMoveShouldSetPanResponderCapture: (_evt, gesture) =>
        Math.abs(gesture.dx) > 18 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2,
      onPanResponderMove: (_evt, gesture) => {
        const { station, count } = swipeState.current;
        // At either end the card still moves, but grudgingly. A card that refuses to budge reads
        // as a screen that has frozen; one that gives a little says there is nothing over there.
        const atEnd = (gesture.dx < 0 && station >= count - 1) || (gesture.dx > 0 && station <= 0);
        slideX.setValue(atEnd ? gesture.dx * 0.25 : gesture.dx);
      },
      onPanResponderRelease: (_evt, gesture) => {
        const { station, count, width, go } = swipeState.current;
        // Velocity as well as distance: a thumb flick is how anyone actually pages through
        // something, and it travels barely forty pixels.
        const target = swipeTarget(gesture.dx, station, count, width, gesture.vx);

        // Nothing to move to: too short a drag, or the end of the workout.
        if (target === null) {
          Animated.spring(slideX, { toValue: 0, useNativeDriver: true, friction: 9 }).start();
          return;
        }

        // Out the way it was pushed; the effect below brings the new one in from the far side.
        Animated.timing(slideX, {
          toValue: target > station ? -width : width,
          duration: 140,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished) go(target);
        });
      },
      onPanResponderTerminate: () => {
        Animated.spring(slideX, { toValue: 0, useNativeDriver: true, friction: 9 }).start();
      },
    }),
  ).current;

  /**
   * Slide the new station in whenever it changes — dragged to, tapped to, or arrived at by
   * finishing the last set.
   *
   * Here rather than in the gesture so that finishing an exercise looks the same as swiping to
   * the next one. Forward always enters from the right, which is the direction the strip runs,
   * so the animation says which way the workout just moved.
   */
  const shownStation = useRef<number | null>(null);
  useEffect(() => {
    if (!focus) {
      shownStation.current = null;
      return;
    }
    const previous = shownStation.current;
    shownStation.current = activeStation;
    if (previous === null || previous === activeStation) return;

    // Each exercise starts at its top: the page under the pinned card is that exercise alone.
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    slideX.setValue(activeStation > previous ? windowWidth : -windowWidth);
    Animated.spring(slideX, { toValue: 0, useNativeDriver: true, friction: 9 }).start();
  }, [activeStation, focus, slideX, windowWidth]);

  const setFocusMode = useCallback((next: boolean) => {
    void hapticLight();
    setFocus(next);
    // Cleared so switching back to focus lands on whatever is unfinished now, rather than on
    // wherever the user happened to be standing before they opened the list.
    setStationIndex(null);
    void SecureStore.setItemAsync(FOCUS_KEY, next ? 'on' : 'off').catch(() => undefined);
  }, []);

  useEffect(() => {
    void SecureStore.getItemAsync(FOCUS_KEY)
      .then((stored) => {
        if (stored === 'off') setFocus(false);
      })
      .catch(() => undefined);
  }, []);

  /** The first exercise of the next station, for the line that says what is coming. */
  const upNextIndex = groups[activeStation + 1]?.[0];
  const upNextName =
    upNextIndex === undefined
      ? null
      : (EXERCISE_BY_KEY.get(exercises[upNextIndex]?.exercise_key ?? '')?.nameHe ?? null);

  /** Each station as the pinned card shows it: its name, whether it is done, its set count. */
  const nowStations = useMemo<NowStation[]>(
    () =>
      groups.map((group, index) => {
        const members = group
          .map((i) => exercises[i])
          .filter((e): e is SessionExerciseWithSets => e !== undefined);
        const first = members[0];
        const working = members.flatMap((e) => e.sets.filter((set) => set.is_warmup !== 1));
        return {
          key: first?.id ?? String(index),
          seed: first ? EXERCISE_BY_KEY.get(first.exercise_key) : undefined,
          label: members
            .map((e) => {
              const seed = EXERCISE_BY_KEY.get(e.exercise_key);
              return seed ? (isHebrew ? seed.nameHe : seed.nameEn) : e.exercise_key;
            })
            .join(' + '),
          done: group.every((i) => exerciseDone[i]),
          doneSets: working.filter((set) => set.done_at !== null).length,
          totalSets: working.length,
        };
      }),
    [groups, exercises, exerciseDone, isHebrew],
  );

  const totals = useMemo(() => {
    let sets = 0;
    let volume = 0;
    // The rail counts sets the user actually ticked off — the design's checkmark — rather than
    // sets with numbers in them, which exist from the moment a row is added.
    let done = 0;
    for (const exercise of exercises) {
      for (const set of exercise.sets) {
        if (set.is_warmup === 1) continue;
        sets += 1;
        volume += (set.weight_kg ?? 0) * (set.reps ?? 0);
        if (set.done_at !== null) done += 1;
      }
    }
    return { sets, volume, done };
  }, [exercises]);

  /** The first set still untouched, as "Exercise · set N" — the prototype's `nextSetLabel`. */
  const nextSetLabel = useMemo(() => {
    for (const exercise of exercises) {
      // A warm-up with work already ticked below it was skipped, not left for later. Rows for
      // last time's warm-ups now arrive on their own, so skipping one is ordinary, and it
      // should not be announced as what is coming next for the rest of the workout.
      const index = exercise.sets.findIndex(
        (set, at) =>
          set.done_at === null &&
          !(
            set.is_warmup === 1 &&
            exercise.sets.slice(at + 1).some((later) => later.done_at !== null)
          ),
      );
      if (index >= 0) {
        const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
        const name = seed ? (isHebrew ? seed.nameHe : seed.nameEn) : exercise.exercise_key;
        return `${name} · ${t('workout.setNumber')} ${index + 1}`;
      }
    }
    return t('workout.restAllDone');
  }, [exercises, isHebrew, t]);

  // Opens over whatever this screen shows once the trophy has gone, which is normally the
  // workouts home: the session is closed out underneath it.
  const summary = shownSummary(phase);
  const finishReviewModal = summary ? (
    <FinishReviewModal
      review={summary.review}
      onClose={() => dispatch({ type: 'SUMMARY_CLOSED' })}
      onOpenDetails={() => {
        const id = summary.sessionId;
        dispatch({ type: 'SUMMARY_CLOSED' });
        router.push({ pathname: '/session/[id]', params: { id } });
      }}
      satisfaction={summary.satisfaction}
      onSatisfaction={(value) => {
        // Shown at once, saved behind it: the workout's page and its share card read it from
        // the database, so it is there the moment either is opened.
        const id = summary.sessionId;
        dispatch({ type: 'SATISFACTION', sessionId: id, value });
        void (async () => {
          await setSessionSatisfaction(await getExecutor(), userId, id, value);
        })();
      }}
    />
  ) : null;

  if (phase.kind === 'loading') {
    return <SkeletonScreen paddingTop={spacing.md} />;
  }

  if (!sessionId) {
    return (
      <>
        {finishReviewModal}
        <WorkoutHome
          history={history}
          period={historyPeriod}
          onChangePeriod={setHistoryPeriod}
          onStartEmpty={() => void begin()}
          onOpenSession={(id) => router.push({ pathname: '/session/[id]', params: { id } })}
          onSessionOptions={openSessionOptions}
          contentPadding={{
            paddingTop: spacing.lg,
            paddingBottom: insets.bottom + spacing.xxl,
          }}
          refreshing={homeRefreshing}
          onRefresh={handleHomeRefresh}
          onScroll={onTabBarScroll}
        />
      </>
    );
  }

  /**
   * One exercise card.
   *
   * Lifted out of the list so focus mode and the full list draw the identical card — two copies
   * of eighty lines of props is two cards that drift apart, and the one nobody is looking at is
   * the one that rots.
   */
  /** "Machine · Back", under the exercise's name. */
  const subtitleFor = (seed: ExerciseSeed) => {
    const equipment = EQUIPMENT_SEED.find((item) => item.slug === seed.equipmentSlug);
    return [
      equipment ? (isHebrew ? equipment.nameHe : equipment.nameEn) : null,
      t(`muscle.${seed.primaryMuscle}`),
    ]
      .filter(Boolean)
      .join(' · ');
  };

  /*
   * The whole occurrence moves to the pulley. While none of its rows is done or has a value,
   * they are reopened as that pulley had them last time; once one is, they stay. Either way
   * what they show comes from `previous`, which the reload reads for the new pulley — so
   * nothing on the card is left pointing at the old machine.
   */
  const pulleyOccurrence = exercises.find((e) => e.id === pulleySheetFor) ?? null;
  const pickPulley = async (pulleyId: string | null) => {
    if (!pulleyOccurrence || !sessionId) return;
    setPulleySheetFor(null);
    const db = await getExecutor();
    await assignPulleyToOccurrence(db, pulleyOccurrence.id, pulleyId);
    await reshapeOpeningSetsForPulley(
      db,
      userId,
      newId,
      pulleyOccurrence.id,
      pulleyId,
      await getSessionType(db, sessionId),
    );
    await reload(sessionId);
  };
  const addPulley = async (pulley: { name: string; difficulty: PulleyDifficulty | null }) => {
    if (!pulleyOccurrence) return;
    const created = await createPulley(
      await getExecutor(),
      userId,
      newId,
      pulleyOccurrence.exercise_key,
      pulley,
    );
    await pickPulley(created.id);
  };
  const managePulley = async (change: (db: SqlExecutor) => Promise<unknown>) => {
    if (!sessionId) return;
    await change(await getExecutor());
    await reload(sessionId);
  };
  /*
   * The sheet steps aside for the confirmation (a Modal over a Modal is not reliable) and comes
   * back for the same occurrence afterwards. An occurrence already on the archived pulley keeps
   * it, like every past one: its chip then reads "archived pulley" until another is picked.
   */
  const archivePulleyFromSheet = async (pulley: PulleyRow) => {
    const occurrenceId = pulleySheetFor;
    setPulleySheetFor(null);
    if (
      await confirm({
        message: t('pulley.archiveConfirm', { name: pulley.name }),
        confirmLabel: t('pulley.archive'),
      })
    ) {
      await managePulley((db) => archivePulley(db, pulley.id));
    }
    setPulleySheetFor(occurrenceId);
  };

  const renderExercise = (exercise: SessionExerciseWithSets, dragHandle?: DragHandleProps) => {
    const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
    if (!seed) return null;
    const prescription = targets[exercise.exercise_key] ?? null;
    // What each empty set shows: the same set from the last workout of this kind. Worked out
    // here, once per card, because three things below have to agree on it — the row that draws
    // it, the tick that records it, and the warm-up that ramps toward it. A walk or a ride has
    // no rows of this sort.
    const ghosts =
      seed.loadType === 'cardio'
        ? []
        : ghostsFor(
            exercise.sets.map((set) => ({ isWarmup: set.is_warmup === 1 })),
            previous[exercise.id]?.map((p) => ({
              weightKg: p.weight_kg,
              reps: p.reps,
              durationSeconds: p.duration_seconds,
              distanceM: p.distance_m,
              isWarmup: p.is_warmup === 1,
            })),
          );
    const firstWorking = exercise.sets.findIndex((set) => set.is_warmup === 0);
    const workingWeightKg =
      firstWorking < 0
        ? null
        : (exercise.sets[firstWorking]!.weight_kg ?? ghosts[firstWorking]?.weightKg ?? null);
    return (
      <ExercisePanel
        name={seed.nameHe}
        // The panel works in positions; the repository works in row ids. Mapped here
        // rather than pushing ids into the component, so the card stays a view of a
        // list and knows nothing about how the rows are stored.
        sets={exercise.sets.map((set) => ({
          weightKg: set.weight_kg,
          reps: set.reps,
          done: set.done_at !== null,
          isWarmup: set.is_warmup === 1,
          rpe: set.rpe,
          toFailure: set.to_failure === 1,
          isDrop: set.is_drop === 1,
          durationSeconds: set.duration_seconds,
          distanceM: set.distance_m,
        }))}
        previous={
          previous[exercise.id]?.map((p) => ({
            weightKg: p.weight_kg,
            reps: p.reps,
            durationSeconds: p.duration_seconds,
            distanceM: p.distance_m,
          })) ?? null
        }
        ghosts={ghosts}
        recordIndex={
          seed.loadType === 'cardio'
            ? null
            : recordSetIndex(
                exercise.sets.map((set) => ({
                  weightKg: set.weight_kg,
                  reps: set.reps,
                  done: set.done_at !== null,
                  isWarmup: set.is_warmup === 1,
                })),
                bests[exercise.exercise_key],
              )
        }
        target={
          prescription
            ? {
                sets: prescription.target_sets,
                repsMin: prescription.target_reps_min,
                repsMax: prescription.target_reps_max,
              }
            : null
        }
        advice={advice[exercise.id] ?? null}
        onApplyAdvice={
          advice[exercise.id] &&
          exercise.sets.some((set) => set.done_at === null && set.is_warmup === 0)
            ? () => applyAdvice(exercise.id, advice[exercise.id]!)
            : undefined
        }
        onSetOptions={(i) => openSetOptions(exercise.id, i)}
        supersetWithNext={exercise.superset_with_next === 1}
        onChangeWeight={(i, next) => {
          const set = exercise.sets[i];
          if (set) patchSet(set.id, { weightKg: next });
        }}
        onChangeReps={(i, next) => {
          const set = exercise.sets[i];
          if (set) patchSet(set.id, { reps: next });
        }}
        // A walk or a ride: how long and how far, where the weights would be.
        cardio={seed.loadType === 'cardio'}
        cardioKey={exercise.id}
        exerciseKey={exercise.exercise_key}
        bodyWeightKg={bodyWeightKg}
        pulleyLabel={
          exercise.pulley_id
            ? (pulleys[exercise.exercise_key]?.find((p) => p.id === exercise.pulley_id)?.name ??
              t('pulley.archived'))
            : null
        }
        onPulley={
          pulleys[exercise.exercise_key] ? () => setPulleySheetFor(exercise.id) : undefined
        }
        onChangeDuration={(i, seconds) => {
          const set = exercise.sets[i];
          if (set) patchSet(set.id, { durationSeconds: seconds });
        }}
        onChangeDistance={(i, metres) => {
          const set = exercise.sets[i];
          if (set) patchSet(set.id, { distanceM: metres });
        }}
        /*
         * A tap on a number opens a field above the phone's numeric keyboard. The field
         * is deliberately not this row: a row is rebuilt by every reload, which is what
         * used to eat the first digit typed into one, and a row low in the list is where
         * the keys draw. See NumberEntryBar. Tapping a second number while the first is
         * open hands the same field over, so the keyboard never drops in between.
         */
        onEditValue={(i, field, measure) => {
          const set = exercise.sets[i];
          if (!set) return;
          // How to find the row, for moving it clear of the keyboard. If the keys are
          // already up — a second number tapped while the first is open — nothing more
          // is going to announce them, so the row is moved now. Otherwise it is moved
          // when the list shrinks to make room for them.
          editingRow.current = measure ?? null;
          if (keyboardEdge.current !== null) revealEditingRow();
          const label = `${seed.nameHe} · ${t('workout.setNumber')} ${i + 1}`;
          const cardio = seed.loadType === 'cardio';
          // Behind the empty field, what the row itself is showing. A ticked set shows none.
          const ghost = set.done_at === null ? ghosts[i] : null;
          const ghostWeightKg = ghost?.weightKg ?? null;
          if (field === 'first') {
            setEntry(
              cardio
                ? {
                    id: `${set.id}:duration`,
                    title: `${label} · ${t('workout.duration')}`,
                    value:
                      set.duration_seconds === null ? null : Math.round(set.duration_seconds / 60),
                    unit: t('workout.minutesShort'),
                    decimals: false,
                    onCommit: (value) =>
                      patchSet(set.id, {
                        durationSeconds: Math.max(0, Math.round(value * 60)),
                      }),
                  }
                : {
                    id: `${set.id}:weight`,
                    title: `${label} · ${t(`common.${weightUnitKey(unit)}`)}`,
                    value: set.weight_kg === null ? null : kgToDisplay(set.weight_kg, unit),
                    hint: ghostWeightKg === null ? null : kgToDisplay(ghostWeightKg, unit),
                    unit: t(`common.${weightUnitKey(unit)}`),
                    onCommit: (value) => {
                      const weightKg = displayWeightToKg(value, unit);
                      const now = liveSet(set.id) ?? set;
                      patchSet(
                        set.id,
                        { weightKg },
                        {
                          complete: shouldAutoComplete({
                            done: now.done_at !== null,
                            field: 'weight',
                            before: { weightKg: now.weight_kg, reps: now.reps },
                            after: { weightKg, reps: now.reps },
                            loadType: seed.loadType,
                          }),
                        },
                      );
                    },
                  },
            );
            return;
          }
          setEntry(
            cardio
              ? {
                  id: `${set.id}:distance`,
                  title: `${label} · ${t('workout.distance')}`,
                  value: set.distance_m === null ? null : metresToDisplay(set.distance_m, unit),
                  unit: t(`common.${distanceUnitKey(unit)}`),
                  onCommit: (value) =>
                    patchSet(set.id, {
                      distanceM: displayDistanceToMetres(value, unit),
                    }),
                }
              : {
                  id: `${set.id}:reps`,
                  title: `${label} · ${t('workout.reps')}`,
                  value: set.reps,
                  hint: ghost?.reps ?? null,
                  decimals: false,
                  // Typing the reps is, nearly always, the moment the set is over:
                  // the weight is what you load beforehand and this is what you find
                  // out. So this is where a set ticks itself — see autoComplete.ts.
                  onCommit: (value) => {
                    const reps = Math.round(value);
                    const now = liveSet(set.id) ?? set;
                    // A weight still showing as last time's is the weight these reps were
                    // done at: nobody types what they got without having looked at what
                    // was on the bar. It is written only if this entry is what finishes
                    // the set — the same moment the tick would have written it.
                    const fill = adoptGhost({ weightKg: now.weight_kg, reps }, ghosts[i]);
                    const complete = shouldAutoComplete({
                      done: now.done_at !== null,
                      field: 'reps',
                      before: { weightKg: now.weight_kg, reps: now.reps },
                      after: { weightKg: fill?.weightKg ?? now.weight_kg, reps },
                      loadType: seed.loadType,
                    });
                    patchSet(set.id, complete ? { reps, ...fill } : { reps }, { complete });
                  },
                },
          );
        }}
        onToggle={(i) => {
          const tapped = exercise.sets[i];
          if (!tapped) return;
          // The panel exposes a toggle; the repository wants the state to move to. The
          // flip happens here so the card never has to know the current value twice —
          // and it is read from the live copy, so a tap never argues with a reload that
          // landed between the row being drawn and the finger arriving.
          const current = liveSet(tapped.id) ?? tapped;
          const ticking = current.done_at === null;
          // Ticking a set that still shows last time's numbers is saying "that, again", so
          // they are written before the tick — by the path a typed number takes, which is
          // also the one that notices a record. Only into fields still empty, and never on
          // the way back: unticking leaves the numbers where they are.
          const fill = ticking
            ? adoptGhost({ weightKg: current.weight_kg, reps: current.reps }, ghosts[i])
            : null;
          if (fill) patchSet(tapped.id, fill, { complete: true, felt: true });
          else toggleDone(tapped.id, ticking);
        }}
        onAddSet={() => addSet(exercise.id)}
        onRemoveSet={exercise.sets.length > 0 ? () => removeLastSet(exercise) : undefined}
        onSwap={() =>
          router.push({
            pathname: '/exercise-picker',
            params: { sessionId, swapExerciseId: exercise.id },
          })
        }
        onShowMuscles={() => showMuscles(seed)}
        onShowGuide={() => openGuide(exercise.exercise_key)}
        onOpenRecord={() =>
          router.push({
            pathname: '/exercise/[key]',
            params: { key: exercise.exercise_key },
          })
        }
        subtitle={subtitleFor(seed)}
        note={planNotes[exercise.exercise_key] ?? null}
        onOptions={() => openExerciseOptions(exercise.id, seed.nameHe)}
        dragHandle={dragHandle}
        // Big in focus mode, where it is the fastest way to confirm the machine in
        // front of you is the one on the screen; a thumbnail in the list, where the
        // question is only which card is which.
        visual={<ExerciseVisual exercise={seed} height={focus ? 210 : 52} />}
        visualLayout={focus ? 'banner' : 'thumb'}
        onBarbell={seed.equipmentSlug === 'barbell'}
        onAddWarmup={() =>
          addWarmup(exercise.id, seed.equipmentSlug === 'barbell', workingWeightKg)
        }
        // Offered only with nothing warmed up yet and a working weight to ramp toward.
        canAddWarmup={
          !exercise.sets.some((set) => set.is_warmup === 1) && (workingWeightKg ?? 0) > 0
        }
      />
    );
  };

  return (
    <KeyboardSafe style={[styles.screen, { paddingTop: spacing.md }]}>
      <WorkoutHeader
        name={sessionName ?? t('workout.activeTitle')}
        doneSets={totals.done}
        totalSets={totals.sets}
        startedAt={startedAt ?? new Date().toISOString()}
        progress={totals.sets === 0 ? 0 : totals.done / totals.sets}
        onFinish={finishNow}
        heartRate={
          liveHeartRate
            ? { bpm: liveHeartRate.bpm, zone: heartRateZone(liveHeartRate.bpm, maxHeartRate) }
            : null
        }
      />

      {/* An unplanned, unnamed workout has no other session of its kind, so "last time" and the
          suggestions quietly widen to every workout. Said out loud rather than left to be
          inferred from numbers that look slightly wrong. */}
      {!typed ? <Banner tone="info">{t('workout.untypedComparison')}</Banner> : null}

      {/* How the exercises are shown, on one quiet line: it changes how the screen behaves and
          is not something to look at while lifting. Focus is the default — during a workout
          the question is what to do now, and eight cards of which seven are not it is an
          answer the reader has to search for. */}
      {timing ? null : (
        <View style={styles.controlsRow}>
          <View style={styles.modeRow}>
            <Pressable
              onPress={() => setFocusMode(true)}
              accessibilityRole="button"
              accessibilityState={{ selected: focus }}
              style={({ pressed }) => [
                styles.modeChip,
                focus && styles.modeChipOn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.modeText, focus && styles.modeTextOn]}>
                {t('workout.focusMode')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setFocusMode(false)}
              accessibilityRole="button"
              accessibilityState={{ selected: !focus }}
              style={({ pressed }) => [
                styles.modeChip,
                !focus && styles.modeChipOn,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.modeText, !focus && styles.modeTextOn]}>
                {t('workout.listMode')}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      <PrToast data={prToast} onDone={() => setPrToast(null)} />

      <RestBanner
        deadline={rest?.deadline ?? null}
        totalSeconds={rest?.total ?? DEFAULT_REST_SECONDS}
        nextLabel={nextSetLabel}
        onExtend={() =>
          setRest((current) =>
            current
              ? {
                  deadline: current.deadline + EXTEND_SECONDS * 1000,
                  total: current.total + EXTEND_SECONDS,
                }
              : current,
          )
        }
        onSkip={() => setRest(null)}
        onComplete={() => setRest(null)}
      />

      {/* Finishing saves straight away; this is the whole of the ceremony. */}
      {phase.kind === 'finishing' ? <FinishedBurst onDone={finishDone} /> : null}
      {finishReviewModal}

      {/* Pinned above the scroll, not inside it: it is the one thing that stays put while the
          exercise under it changes. */}
      {focus && !timing && groups.length > 0 ? (
        <View style={styles.nowCard}>
          <StationNowCard stations={nowStations} active={activeStation} onSelect={goToStation} />
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxl }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        scrollEnabled={!dragging}
        scrollEventThrottle={16}
        onScroll={(event) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
        }}
        onLayout={() => {
          scrollRef.current?.getNativeScrollRef()?.measureInWindow((_x, top, _width, height) => {
            viewport.current = { top, height };
          });
          // The list has just changed size — which, while a number is being typed, means the
          // keyboard has finished taking its share. Now there is room to scroll the row into.
          if (entryOpen.current) revealEditingRow();
        }}
      >
        {exercises.length === 0 ? (
          <EmptyState
            icon={Plus}
            title={t('workout.noExercises')}
            hint={t('workout.noExercisesHint')}
          />
        ) : timing ? (
          <IntervalRunner
            exercises={exercises.map((exercise) => {
              const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
              return {
                name: (isHebrew ? seed?.nameHe : seed?.nameEn) ?? exercise.exercise_key,
                seed,
              };
            })}
            workSeconds={timing.workSeconds}
            restSeconds={timing.restSeconds}
            rounds={timing.rounds}
            // After everything is logged, Start means another round from the top rather than
            // repeating only the last exercise.
            firstUnfinished={Math.max(0, exerciseDone.indexOf(false))}
            onWorkDone={logTimedWork}
          />
        ) : focus ? (
          <>
            {/* The whole station, which for a superset is both exercises: they are performed
                together with no rest between them, and showing one of them alone would be the
                screen arguing with the training. */}
            <Animated.View
              style={{
                transform: [{ translateX: slideX }],
                gap: spacing.md,
                marginTop: spacing.md,
              }}
              {...swipeStation.panHandlers}
            >
              {(groups[activeStation] ?? []).map((index) => {
                const exercise = exercises[index];
                return exercise ? (
                  <Fragment key={exercise.id}>{renderExercise(exercise)}</Fragment>
                ) : null;
              })}
            </Animated.View>

            {/* What is coming, so moving on is a decision rather than a surprise. */}
            {upNextName ? (
              <Text style={styles.stationNext} numberOfLines={1}>
                {t('workout.upNext')}: {upNextName}
              </Text>
            ) : autoStation === null ? (
              <Text style={styles.stationNext}>{t('workout.everythingDone')}</Text>
            ) : null}
          </>
        ) : (
          <DragReorderList
            data={exercises}
            keyExtractor={(exercise) => exercise.id}
            onReorder={moveExercise}
            onDragStateChange={setDragging}
            onDragMove={autoScroll}
            renderItem={(exercise, _index, dragHandle) => renderExercise(exercise, dragHandle)}
          />
        )}

        <Pressable
          onPress={() => router.push({ pathname: '/exercise-picker', params: { sessionId } })}
          style={styles.addExercise}
          accessibilityRole="button"
        >
          <Text style={styles.addExerciseText}>+ {t('workout.addExercise')}</Text>
        </Pressable>

        {/* Finishing is in the header now, top right. A tap there only opens the summary —
            the workout ends when that is confirmed — so a mis-tap costs nothing. */}
      </ScrollView>

      {pulleyOccurrence ? (
        <PulleySheet
          pulleys={pulleys[pulleyOccurrence.exercise_key] ?? []}
          group={pulleyGroupOf(EXERCISE_BY_KEY.get(pulleyOccurrence.exercise_key))}
          bests={pulleyBests[pulleyOccurrence.exercise_key] ?? {}}
          selectedId={pulleyOccurrence.pulley_id ?? null}
          onPick={(id) => void pickPulley(id)}
          onAdd={(pulley) => void addPulley(pulley)}
          onRename={(id, name) => void managePulley((db) => renamePulley(db, id, name))}
          onSetDifficulty={(id, difficulty) =>
            void managePulley((db) => setPulleyDifficulty(db, id, difficulty))
          }
          onArchive={(pulley) => void archivePulleyFromSheet(pulley)}
          onClose={() => setPulleySheetFor(null)}
        />
      ) : null}

      {/* Last in the column on purpose. KeyboardSafe pads the bottom of this view by the height
          of the keyboard, and whatever is last sits on top of that padding — which is to say,
          directly above the keys. Not a Modal: see NumberEntryBar for why that cannot work. */}
      {entry ? (
        <NumberEntryBar
          request={entry}
          onClose={() => {
            setEntry(null);
            editingRow.current = null;
          }}
          onLayout={(event) => {
            entryBarHeight.current = event.nativeEvent.layout.height;
          }}
        />
      ) : null}
    </KeyboardSafe>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    screen: ViewStyle;
    controlsRow: ViewStyle;
    modeRow: ViewStyle;
    modeChip: ViewStyle;
    modeChipOn: ViewStyle;
    modeText: TextStyle;
    modeTextOn: TextStyle;
    stationNav: ViewStyle;
    stationButton: ViewStyle;
    stationButtonOff: ViewStyle;
    stationGlyph: TextStyle;
    stationMiddle: ViewStyle;
    stationCount: TextStyle;
    stationNext: TextStyle;
    nowCard: ViewStyle;
    pressed: ViewStyle;
    topBar: ViewStyle;
    topMain: ViewStyle;
    sessionName: TextStyle;
    elapsed: TextStyle;
    topSub: TextStyle;
    progressTrack: ViewStyle;
    progressFill: ViewStyle;
    finishButton: ViewStyle;
    finishButtonText: TextStyle;
    addExercise: ViewStyle;
    addExerciseText: TextStyle;
  }>({
    screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: spacing.lg },
    controlsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginTop: spacing.sm,
      marginBottom: spacing.md,
    },
    modeRow: { flexDirection: 'row', gap: 6 },
    nowCard: { marginBottom: spacing.sm, zIndex: 2 },
    modeChip: {
      paddingVertical: 4,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceRaised,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
    },
    modeChipOn: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
    modeText: { color: colors.textMuted, fontSize: 11 },
    modeTextOn: { color: colors.accent, fontWeight: '700' },
    stationNav: {
      // Pinned against the app's RTL layout on purpose — see the swipe handler for why the strip
      // runs left to right in every language.
      direction: 'ltr',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
    },
    stationButton: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceRaised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stationButtonOff: { opacity: 0.35 },
    stationGlyph: { color: colors.text, fontSize: 22, lineHeight: 24 },
    stationMiddle: { flex: 1, alignItems: 'center' },
    stationCount: {
      color: colors.textSecondary,
      fontSize: fontSize.xs,
      fontVariant: ['tabular-nums'],
    },
    stationNext: {
      color: colors.textMuted,
      fontSize: 12,
      marginTop: spacing.md,
      textAlign: 'center',
    },
    pressed: { opacity: 0.7 },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    topMain: { flex: 1, marginEnd: spacing.sm },
    sessionName: {
      color: colors.accent,
      fontSize: fontSize.sm,
      fontWeight: '700',
      textAlign: 'auto',
    },
    elapsed: { color: colors.text, fontSize: fontSize.xl, fontWeight: '800' },
    topSub: { color: colors.textMuted, fontSize: fontSize.xs, textAlign: 'auto' },
    // 4px rail, matching the prototype's sticky header. `sunk` there is the app background, so
    // the unfilled portion reads as a groove rather than another surface.
    progressTrack: {
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.bg,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      marginBottom: spacing.md,
    },
    progressFill: { height: '100%', backgroundColor: colors.accent, borderRadius: 2 },
    finishButton: {
      marginTop: spacing.lg,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      backgroundColor: colors.accentSoft,
      borderRadius: radius.pill,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      alignItems: 'center',
    },
    finishButtonText: { color: colors.accent, fontSize: fontSize.md, fontWeight: '700' },
    addExercise: {
      marginTop: spacing.sm,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.accent,
      alignItems: 'center',
    },
    addExerciseText: { color: colors.accent, fontSize: fontSize.md, fontWeight: '700' },
  });
