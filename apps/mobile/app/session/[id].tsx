/**
 * Past-session detail: what was done, plus edit / rename / repeat / delete.
 *
 * Naming lives here rather than only in the finish flow because `Alert.prompt` is iOS-only —
 * this screen gives Android a real text field, so the template feature is not silently
 * unusable on half the platforms.
 *
 * Editing is behind an explicit toggle rather than always-on. Every field here writes straight
 * to SQLite on blur, so an always-editable history screen would turn a mistyped tap while
 * scrolling into a silent corruption of a workout logged weeks ago. Read is the default; edit
 * is a decision.
 */

import { EXERCISE_SEED, type ExerciseSeed } from '@fit/shared/catalog';
import { router, useLocalSearchParams } from 'expo-router';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ScrollView,
  Share,
  StyleSheet,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Pressable } from '../../src/components/Pressable.js';
import { Text, TextInput } from '../../src/components/Text.js';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '../../src/auth/CurrentUserProvider.js';
import { useUnit } from '../../src/UnitsProvider.js';
import {
  distanceUnitKey,
  formatVolume,
  kgToDisplay,
  metresToDisplay,
  weightUnitKey,
} from '../../src/units.js';
import { bestSetIndex, formatSet } from '../../src/workout/setFormat.js';
import { shareCardModel } from '../../src/workout/shareCard.js';
import { workoutShareText, type ShareExercise } from '../../src/workout/shareText.js';
import { ShareCardModal } from '../../src/components/workout/ShareCardModal.js';
import { WorkoutShareCard } from '../../src/components/workout/WorkoutShareCard.js';
import { sessionLoad } from '@fit/shared/calculations';
import { useActionSheet } from '../../src/components/ActionSheetProvider.js';
import { ExerciseCard, type PreviousSet } from '../../src/components/ExerciseCard.js';
import { SessionExerciseSummary } from '../../src/components/workout/SessionExerciseSummary.js';
import { SessionReviewCard } from '../../src/components/workout/SessionReviewCard.js';
import { loadSessionHistory } from '../../src/db/monthlyReview.js';
import { reviewSession, type SessionReview } from '@fit/shared/progress';
import { KeyboardSafe } from '../../src/components/KeyboardSafe.js';
import {
  Card,
  MetricTile,
  ScreenHeader,
  SectionTitle,
  SkeletonScreen,
} from '../../src/components/ui.js';
import { getExecutor, newId } from '../../src/db/provider.js';
import { pulleyNamesById } from '../../src/db/pulleys.js';
import {
  addExerciseToSession,
  addSetCopyingPrevious,
  deleteSession,
  getPreviousSessionSets,
  getSessionDetail,
  markSetDone,
  removeExerciseFromSession,
  removeSet,
  renameSession,
  SESSION_NOTE_LIMIT,
  setSessionNotes,
  updateSet,
  type SessionExerciseWithSets,
  type WorkoutSessionRow,
} from '../../src/db/workouts.js';
import {
  compareWithPreviousSameWorkout,
  type SameWorkoutComparison,
} from '../../src/db/workoutProgress.js';
import { useTheme } from '../../src/ThemeProvider.js';
import { fontSize, radius, shadow, spacing, type ColorPalette } from '../../src/theme.js';
import { Check, PencilSimple, ShareNetwork } from 'phosphor-react-native';
import { IconText } from '../../src/components/Glyph.js';

const EXERCISE_BY_KEY = new Map<string, ExerciseSeed>(
  EXERCISE_SEED.map((exercise) => [exercise.nameEn, exercise]),
);

/** Same span the active workout offers — below 6 a set is a warm-up, which has its own word. */
const RPE_CHOICES = [6, 7, 8, 9, 10] as const;

export default function SessionDetailScreen() {
  const { confirm, ask } = useActionSheet();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { id, addExercise, mode } = useLocalSearchParams<{
    id: string;
    addExercise?: string;
    /** `edit` arrives from the history menu; anything else opens the workout to be read. */
    mode?: string;
  }>();
  const canEdit = mode === 'edit';
  const isHebrew = i18n.language === 'he';
  const userId = useCurrentUserId();
  const unit = useUnit();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [session, setSession] = useState<WorkoutSessionRow | null>(null);
  const [exercises, setExercises] = useState<SessionExerciseWithSets[]>([]);
  const [previous, setPrevious] = useState<Record<string, PreviousSet[] | null>>({});
  /** Pulley names by pulley id, archived ones included. */
  const [pulleyNames, setPulleyNames] = useState<Record<string, string>>({});
  // What got better than last time, what stayed and what went down. See SessionReviewCard.
  const [review, setReview] = useState<SessionReview | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [loading, setLoading] = useState(true);
  // Opened to be read unless the history menu said otherwise — see `canEdit`.
  const [editing, setEditing] = useState(false);
  /** The picture of this workout is up, to be looked at and sent. */
  const [sharing, setSharing] = useState(false);
  // This workout against the previous one of the same name, for the card it is shared as.
  const [sameType, setSameType] = useState<SameWorkoutComparison | null>(null);

  /**
   * Minutes from the recorded start and end rather than a stored duration — there isn't one,
   * and deriving it keeps the number honest if either timestamp is ever corrected.
   */
  const sessionEffortLoad = useMemo(() => {
    if (!session?.started_at || !session.ended_at) return null;
    const minutes = (Date.parse(session.ended_at) - Date.parse(session.started_at)) / 60000;
    return sessionLoad(session.session_rpe, minutes);
  }, [session]);

  const load = useCallback(async () => {
    if (!id) return;
    const db = await getExecutor();
    const detail = await getSessionDetail(db, id);
    setSession(detail.session);
    setExercises(detail.exercises);
    setNameDraft(detail.session?.name ?? '');
    setNoteDraft(detail.session?.notes ?? '');

    const nextPrevious: Record<string, PreviousSet[] | null> = {};
    for (const exercise of detail.exercises) {
      const sets = await getPreviousSessionSets(
        db,
        userId,
        exercise.exercise_key,
        id,
        undefined,
        exercise.pulley_id ?? null,
      );
      // By occurrence: two cards of one exercise can be on different pulleys.
      nextPrevious[exercise.id] = sets.length > 0 ? sets : null;
    }
    setPrevious(nextPrevious);
    setPulleyNames(
      await pulleyNamesById(
        db,
        detail.exercises.flatMap((exercise) => (exercise.pulley_id ? [exercise.pulley_id] : [])),
      ),
    );
    setReview(
      reviewSession(
        await loadSessionHistory(db, userId, id),
        id,
        detail.exercises.map((exercise) => exercise.exercise_key),
      ),
    );
    setSameType(
      detail.session?.ended_at ? await compareWithPreviousSameWorkout(db, userId, id) : null,
    );
    setLoading(false);
  }, [id, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Returning from the picker carries the chosen exercise in a param. The ref stops an
  // unrelated re-render from replaying it and adding the same exercise twice.
  const handledParam = useRef<string | null>(null);
  useEffect(() => {
    if (!addExercise || !id || handledParam.current === addExercise) return;
    handledParam.current = addExercise;
    void (async () => {
      const db = await getExecutor();
      const exerciseId = await addExerciseToSession(db, newId, id, addExercise);
      await addSetCopyingPrevious(db, newId, exerciseId);
      await load();
      setEditing(true);
      router.setParams({ addExercise: '' });
    })();
  }, [addExercise, id, load]);

  const toggleDone = useCallback(
    (setId: string, done: boolean) => {
      void (async () => {
        const db = await getExecutor();
        await markSetDone(db, setId, done);
        await load();
      })();
    },
    [load],
  );

  const patchSet = useCallback(
    (setId: string, patch: Record<string, number | boolean | null>) => {
      void (async () => {
        const db = await getExecutor();
        await updateSet(db, setId, patch);
        await load();
      })();
    },
    [load],
  );

  const addSetTo = useCallback(
    (sessionExerciseId: string) => {
      void (async () => {
        const db = await getExecutor();
        await addSetCopyingPrevious(db, newId, sessionExerciseId);
        await load();
      })();
    },
    [load],
  );

  const deleteSet = useCallback(
    (setId: string) => {
      void (async () => {
        const db = await getExecutor();
        await removeSet(db, setId);
        await load();
      })();
    },
    [load],
  );

  const dropExercise = useCallback(
    (sessionExerciseId: string) => {
      void (async () => {
        const ok = await confirm({
          message: t('workout.confirmRemoveExercise'),
          confirmLabel: t('workout.removeExercise'),
        });
        if (!ok) return;
        const db = await getExecutor();
        await removeExerciseFromSession(db, sessionExerciseId);
        await load();
      })();
    },
    [load, t, confirm],
  );

  /**
   * One set's menu, the same one the active workout offers.
   *
   * Editing a finished session is where a stray set actually gets noticed — you are reading the
   * workout back rather than living it — and it was the screen where deleting one was hardest to
   * reach.
   */
  const openSetOptions = useCallback(
    (setId: string) => {
      const set = exercises.flatMap((ex) => ex.sets).find((s) => s.id === setId);
      if (!set) return;

      void (async () => {
        const choice = await ask({
          title: `${t('workout.setNumber')} ${set.set_index}`,
          actions: [
            { label: t(set.is_warmup === 1 ? 'workout.markAsWorking' : 'workout.markAsWarmup') },
            { label: t('workout.rateEffort') },
            { label: t(set.to_failure === 1 ? 'workout.clearToFailure' : 'workout.markToFailure') },
            { label: t('workout.removeSet'), destructive: true },
          ],
        });

        if (choice === 0) patchSet(set.id, { isWarmup: set.is_warmup === 0 });
        else if (choice === 1) {
          const rated = await ask({
            title: t('workout.rateEffort'),
            message: t('workout.rateEffortHint'),
            actions: [
              ...RPE_CHOICES.map((value) => ({ label: t(`workout.rpe${value}`) })),
              { label: t('workout.rpeClear') },
            ],
          });
          if (rated === null) return;
          patchSet(set.id, { rpe: RPE_CHOICES[rated] ?? null });
        } else if (choice === 2) patchSet(set.id, { toFailure: set.to_failure === 0 });
        else if (choice === 3) deleteSet(set.id);
      })();
    },
    [exercises, ask, t, patchSet, deleteSet],
  );

  const saveName = async () => {
    if (!id) return;
    const db = await getExecutor();
    await renameSession(db, userId, id, nameDraft);
    await load();
  };

  const saveNote = async () => {
    if (!id) return;
    // Only when it differs: leaving the field without typing must not stamp the workout as
    // changed and send it to the cloud again for nothing.
    if ((noteDraft.trim() || null) === (session?.notes?.trim() || null)) return;
    const db = await getExecutor();
    await setSessionNotes(db, userId, id, noteDraft);
    await load();
  };

  const remove = () => {
    if (!id) return;
    void (async () => {
      const ok = await confirm({
        message: t('history.confirmDelete'),
        confirmLabel: t('history.delete'),
      });
      if (!ok) return;
      const db = await getExecutor();
      await deleteSession(db, userId, id);
      router.back();
    })();
  };

  if (loading) {
    return <SkeletonScreen paddingTop={spacing.lg} />;
  }

  if (!session) {
    return (
      <View style={[styles.centered, { paddingTop: spacing.xxl }]}>
        <Text style={styles.muted}>{t('common.error')}</Text>
        <Pressable onPress={() => router.back()} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>{t('common.cancel')}</Text>
        </Pressable>
      </View>
    );
  }

  const totalSets = exercises.reduce(
    (sum, e) => sum + e.sets.filter((s) => s.is_warmup === 0).length,
    0,
  );
  /** "Thursday, 17 September · 19:24 · 51 min" — placed, timed and measured in one line. */
  const started = new Date(session.started_at);
  const minutes = session.ended_at
    ? Math.max(
        1,
        Math.round((Date.parse(session.ended_at) - Date.parse(session.started_at)) / 60000),
      )
    : null;
  const when = [
    started.toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }),
    started.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' }),
    minutes === null ? null : `${minutes} ${t('history.minutes')}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const volume = exercises.reduce(
    (sum, e) =>
      sum +
      e.sets
        .filter((s) => s.is_warmup === 0)
        .reduce((v, s) => v + (s.weight_kg ?? 0) * (s.reps ?? 0), 0),
    0,
  );

  /** The words a set is written in, in the units this person reads. */
  const setLabels = {
    weight: t(`common.${weightUnitKey(unit)}`),
    distance: t(`common.${distanceUnitKey(unit)}`),
    seconds: t('workout.seconds'),
  };

  /**
   * Each lift as it is told to someone else: by its best set. The message and the picture are
   * the same workout, so they are told from the same list.
   */
  const sharedExercises = (): ShareExercise[] =>
    exercises.map((exercise) => {
      const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
      const best = bestSetIndex(exercise.sets);
      const bestSet = best === null ? undefined : exercise.sets[best];
      return {
        name: seed ? (isHebrew ? seed.nameHe : seed.nameEn) : exercise.exercise_key,
        best: bestSet
          ? formatSet(
              {
                ...bestSet,
                weight_kg:
                  bestSet.weight_kg === null ? null : kgToDisplay(bestSet.weight_kg, unit),
                distance_m:
                  bestSet.distance_m === null
                    ? null
                    : metresToDisplay(bestSet.distance_m, unit),
              },
              setLabels,
            )
          : null,
        sets: exercise.sets.filter((set) => set.is_warmup === 0).length,
      };
    });

  const shareTitle = session.name?.trim() || t('history.sessionTitle');
  const shareWhen = started.toLocaleDateString(i18n.language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  /**
   * Hand the workout to the system's share sheet, as text. See `shareText.ts` for what it says.
   */
  const shareAsText = () => {
    const message = workoutShareText(
      {
        title: shareTitle,
        when: shareWhen,
        minutes,
        sets: totalSets,
        volume:
          volume > 0 ? `${formatVolume(volume, unit)} ${t(`common.${weightUnitKey(unit)}`)}` : null,
        exercises: sharedExercises(),
      },
      {
        minutes: (count) => `${count} ${t('history.minutes')}`,
        sets: (count) => `${count} ${t('history.sets')}`,
        more: (count) => t('history.shareMore', { count }),
        footer: t('history.shareFooter'),
      },
    );
    // Dismissing the sheet is not an error, and a share that could not be opened has nothing
    // useful to say to someone who only wanted to send a message.
    void Share.share({ message }).catch(() => undefined);
  };

  /**
   * The workout as a picture — what the share button opens. Built only while the card is up:
   * it is a list walked and formatted, and nobody is looking at it the rest of the time.
   */
  // Given in the summary that opens when the workout is finished; the share window does not ask
  // (the owner, 2026-11-13), it only shows what was said.
  const satisfaction = session.satisfaction ?? null;

  /**
   * The workout as a picture — what the share button opens: where it progressed against the
   * previous workout of the same kind and by how much, where to push next, and how satisfied
   * you were (see `workout/shareCard.ts`). Built only while the card is up.
   */
  const shareCard = sharing
    ? shareCardModel(
        {
          title: shareTitle,
          when: shareWhen,
          minutes,
          sets: totalSets,
          satisfaction,
          exercises: exercises.map((exercise) => {
            const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
            return {
              key: exercise.exercise_key,
              name: seed ? (isHebrew ? seed.nameHe : seed.nameEn) : exercise.exercise_key,
              // The sets compared with last time: worked and ticked off, as the comparison reads.
              sets: exercise.sets
                .filter((set) => set.is_warmup === 0 && set.done_at !== null)
                .map((set) => ({
                  weightKg: set.weight_kg,
                  reps: set.reps,
                  durationSeconds: set.duration_seconds,
                  distanceM: set.distance_m,
                })),
            };
          }),
          comparison: sameType
            ? {
                when: new Date(sameType.previous.startedAt).toLocaleDateString(i18n.language, {
                  day: 'numeric',
                  month: 'numeric',
                }),
                satisfaction: sameType.previous.satisfaction,
                changes: sameType.changes,
              }
            : null,
        },
        {
          minutes: t('history.minutes'),
          sets: t('history.sets'),
          satisfaction: t('history.satisfaction'),
          // "85×8" in the reader's units; a bodyweight set by its reps; a timed or distance set
          // has no line of its own here.
          formatSet: (set) => {
            if (set.reps === null) return null;
            if (set.weightKg !== null && set.weightKg > 0) {
              return `${kgToDisplay(set.weightKg, unit)}×${set.reps}`;
            }
            return t('history.shareRepsOnly', { count: set.reps });
          },
          previous: (set) => t('history.sharePrevious', { set }),
          sameAsBefore: t('history.shareSameAsBefore'),
          reps: (value) => t('history.shareRepsChange', { value }),
          setsChange: (value) => t('history.shareSetsChange', { value }),
          setCount: (count) => `${count} ${t('history.sets')}`,
          satisfactionFrom: (then) => t('history.shareSatisfactionFrom', { then }),
          comparedWith: (when) => t('history.shareComparedWith', { when }),
          progressedTitle: t('history.shareProgressed'),
          pushTitle: t('history.sharePush'),
          newTitle: t('history.shareNew'),
          exercisesTitle: t('history.exercises'),
        },
      )
    : null;

  return (
    <KeyboardSafe>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.xxl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* The workout's own name, which is what distinguishes this page from every other
            page of its kind — "האימון" says only which screen you are on. */}
        <ScreenHeader title={session.name?.trim() || t('history.sessionTitle')} />

        {/* The workout at a glance: what it was called, when, and what it came to. The name is
            the heading rather than a field in a box — it is read far more often than it is
            changed, and tapping it is still enough to change it. */}
        <Card>
          {canEdit ? (
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              onEndEditing={() => void saveName()}
              placeholder={t('history.namePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.nameInput}
              returnKeyType="done"
            />
          ) : (
            <Text style={styles.nameInput}>{nameDraft || t('history.unnamed')}</Text>
          )}
          <Text style={styles.when}>{when}</Text>

          <View style={styles.tiles}>
            <MetricTile value={String(exercises.length)} label={t('history.exercises')} />
            <MetricTile value={String(totalSets)} label={t('history.sets')} />
            {volume > 0 ? (
              <MetricTile
                value={`${formatVolume(volume, unit)} ${t(`common.${weightUnitKey(unit)}`)}`}
                label={t('history.volume')}
              />
            ) : null}
          </View>

          {/* The rating survives past the sheet that asked for it. A number collected once and
              never shown again is the pattern this app has been unpicking all week. */}
          {session.session_rpe !== null ? (
            <View style={styles.effortChip}>
              <Text style={styles.effortText}>
                {t(`workout.effort${session.session_rpe}`)}
                {sessionEffortLoad !== null ? ` · ${t('workout.load')} ${sessionEffortLoad}` : ''}
              </Text>
            </View>
          ) : null}
          {/* Said in the share window, and kept here for the next look at this workout. */}
          {satisfaction !== null ? (
            <View style={styles.effortChip}>
              <Text style={styles.effortText}>
                {t('history.satisfaction')} {satisfaction}/10
              </Text>
            </View>
          ) : null}
        </Card>

        {/* Only the edit toggle, and only when this was opened to be edited. Repeating lives
            in the history row's own menu now: it starts a new workout rather than changing this
            one, which made it the odd button out on a page about what already happened. */}
        {/* Sharing is for a workout that is over: one still open has nothing to report yet. */}
        {session.ended_at && !canEdit ? (
          <View style={styles.actions}>
            <Pressable
              onPress={() => setSharing(true)}
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <IconText icon={ShareNetwork} style={styles.actionText}>
                {t('history.share')}
              </IconText>
            </Pressable>
          </View>
        ) : null}

        {canEdit ? (
          <View style={styles.actions}>
            {session.ended_at ? (
              <Pressable
                onPress={() => setSharing(true)}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <IconText icon={ShareNetwork} style={styles.actionText}>
                  {t('history.share')}
                </IconText>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setEditing((current) => !current)}
              style={({ pressed }) => [
                styles.action,
                editing && styles.actionPrimary,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              <IconText
                icon={editing ? Check : PencilSimple}
                style={[styles.actionText, editing && styles.actionPrimaryText]}
              >
                {editing ? t('history.editDone') : t('history.edit')}
              </IconText>
            </Pressable>
          </View>
        ) : null}

        {/* The summary first, once the workout is over and while it is being read: what got
            better than last time, what stayed, what went down. While editing, the sets are
            changing under it, and it would argue with them. */}
        {session.ended_at && !editing && review ? <SessionReviewCard review={review} /> : null}

        {/* A note on the workout, for whoever reads it later: the person who did it, and their
            coach if they have one — which the line under the field says, because a note is the
            one thing here a person might write differently knowing who else will see it. Only
            once the workout is over: during it, the screen is for logging. */}
        {session.ended_at ? (
          <Card>
            <SectionTitle>{t('history.note')}</SectionTitle>
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              onEndEditing={() => void saveNote()}
              placeholder={t('history.notePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={styles.noteInput}
              maxLength={SESSION_NOTE_LIMIT}
              multiline
            />
            <Text style={styles.noteHint}>{t('history.noteHint')}</Text>
          </Card>
        ) : null}

        <SectionTitle>{t('history.exercises')}</SectionTitle>

        {editing
          ? exercises.map((exercise) => {
              const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
              if (!seed) return null;
              return (
                <ExerciseCard
                  key={exercise.id}
                  exercise={seed}
                  sets={exercise.sets}
                  previousSets={previous[exercise.id] ?? null}
                  onAddSet={() => addSetTo(exercise.id)}
                  onRemoveSet={deleteSet}
                  onSetOptions={openSetOptions}
                  onUpdateSet={patchSet}
                  onToggleDone={toggleDone}
                  onRemoveExercise={() => dropExercise(exercise.id)}
                />
              );
            })
          : exercises.map((exercise) => {
              const seed = EXERCISE_BY_KEY.get(exercise.exercise_key);
              return (
                <SessionExerciseSummary
                  key={exercise.id}
                  seed={seed}
                  name={seed ? (isHebrew ? seed.nameHe : seed.nameEn) : exercise.exercise_key}
                  sets={exercise.sets}
                  pulleyName={exercise.pulley_id ? pulleyNames[exercise.pulley_id] : null}
                />
              );
            })}

        {editing ? (
          <Pressable
            onPress={() =>
              router.push({
                pathname: '/exercise-picker',
                params: { returnTo: `/session/${id}`, sessionId: id },
              })
            }
            style={styles.addExerciseButton}
            accessibilityRole="button"
          >
            <Text style={styles.addExerciseText}>+ {t('workout.addExercise')}</Text>
          </Pressable>
        ) : null}

        {/* Deleting lives in the history list's own menu, where the workout is a row to hold
            rather than a page you are already reading. */}
        {canEdit ? (
          <Pressable onPress={remove} style={styles.deleteButton} accessibilityRole="button">
            <Text style={styles.deleteButtonText}>{t('history.delete')}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <ShareCardModal
        visible={sharing && shareCard !== null}
        renderCard={(ref) =>
          shareCard ? (
            <WorkoutShareCard ref={ref} model={shareCard} footer={t('history.shareFooter')} />
          ) : null
        }
        onClose={() => setSharing(false)}
        onShareText={shareAsText}
      />
    </KeyboardSafe>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    screen: ViewStyle;
    content: ViewStyle;
    centered: ViewStyle;
    muted: TextStyle;
    header: ViewStyle;
    back: TextStyle;
    nameInput: TextStyle;
    noteInput: TextStyle;
    noteHint: TextStyle;
    when: TextStyle;
    tiles: ViewStyle;
    effortChip: ViewStyle;
    effortText: TextStyle;
    actions: ViewStyle;
    action: ViewStyle;
    actionPrimary: ViewStyle;
    actionText: TextStyle;
    actionPrimaryText: TextStyle;
    pressed: ViewStyle;
    addExerciseButton: ViewStyle;
    addExerciseText: TextStyle;
    deleteButton: ViewStyle;
    deleteButtonText: TextStyle;
    secondaryButton: ViewStyle;
    secondaryButtonText: TextStyle;
  }>({
    screen: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: spacing.lg, gap: spacing.md },
    centered: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
    muted: { color: colors.textMuted, fontSize: fontSize.sm },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    back: { color: colors.accent, fontSize: fontSize.xl, fontWeight: '700' },
    // The name is the heading of the card, and a field only once it is tapped: no box, no border,
    // the type size of a title. It is read every time this screen opens and edited almost never.
    noteInput: {
      color: colors.text,
      fontSize: fontSize.md,
      lineHeight: 22,
      minHeight: 66,
      textAlign: 'auto',
      textAlignVertical: 'top',
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceRaised,
    },
    noteHint: {
      color: colors.textMuted,
      fontSize: fontSize.xs,
      textAlign: 'auto',
      marginTop: spacing.xs,
    },
    nameInput: {
      color: colors.text,
      fontSize: fontSize.xl,
      fontWeight: '700',
      padding: 0,
      textAlign: 'auto',
    },
    when: { color: colors.textMuted, fontSize: fontSize.sm, marginTop: 2, textAlign: 'auto' },
    tiles: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    effortChip: {
      alignSelf: 'flex-start',
      marginTop: spacing.sm,
      paddingVertical: spacing.xxs,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceRaised,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
    },
    effortText: {
      color: colors.textSecondary,
      fontSize: fontSize.xs,
      fontVariant: ['tabular-nums'],
    },
    actions: { flexDirection: 'row', gap: spacing.sm },
    action: {
      flex: 1,
      paddingVertical: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      ...shadow(colors.shadow).card,
      alignItems: 'center',
    },
    actionPrimary: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    actionText: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: '700' },
    actionPrimaryText: { color: colors.accent, fontSize: fontSize.sm, fontWeight: '700' },
    pressed: { opacity: 0.7 },
    addExerciseButton: {
      marginTop: spacing.md,
      paddingVertical: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: 'dashed',
      alignItems: 'center',
    },
    addExerciseText: { color: colors.accent, fontSize: fontSize.sm, fontWeight: '700' },
    deleteButton: { marginTop: spacing.xl, padding: spacing.md, alignItems: 'center' },
    deleteButtonText: { color: colors.danger, fontSize: fontSize.sm },
    secondaryButton: { marginTop: spacing.lg, padding: spacing.md },
    secondaryButtonText: { color: colors.accent, fontSize: fontSize.md },
  });
