/**
 * Today — the design handoff's home screen.
 *
 * One question, answered in one glance: what am I training today, and can I start it now. The
 * greeting and date place you, the workout card is the whole point, the streak strip is the
 * reason to come back, and three numbers say how the week is going. Nothing else: the handoff is
 * explicit that the week summary is "deliberately three numbers, no more".
 *
 * Four states, all specified: loaded, brand-new user, loading and error. The error state
 * deliberately says the local data is safe — everything here is read from SQLite on the device,
 * so a failure is always about the read, never about lost training.
 */

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Barbell, CalendarBlank, ForkKnife, Scales, Sparkle } from 'phosphor-react-native';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../src/components/Pressable.js';
import { Text } from '../../src/components/Text.js';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../../src/auth/AuthProvider.js';
import { useCurrentUserId } from '../../src/auth/CurrentUserProvider.js';
import { useAvatar } from '../../src/profile/useAvatar.js';
import { onRowsPulled } from '../../src/sync/profileEvents.js';
import { useSync } from '../../src/sync/SyncProvider.js';
import { SyncTrouble } from '../../src/sync/SyncTrouble.js';
import { weekForWidget, writeWidgetSnapshot } from '../../src/widget/snapshot.js';
import { QuickActions } from '../../src/components/home/QuickActions.js';
import {
  GreetingRow,
  NutritionCard,
  RestDayCard,
  UnplannedDayCard,
  StreakCard,
  TodayWorkoutCard,
  WeekSummaryRow,
  WeightTrendCard,
  TrainedTodayCard,
} from '../../src/components/home/TodayCards.js';
import { KeyboardSafe } from '../../src/components/KeyboardSafe.js';
import { FadeSlideIn } from '../../src/components/motion.js';
import { Skeleton } from '../../src/components/ui.js';
import { useFieldAboveKeyboard } from '../../src/components/useFieldAboveKeyboard.js';
import { useTabBarScroll } from '../../src/components/TabBarScroll.js';
import { WaterCard } from '../../src/components/WaterCard.js';
import {
  getHomeNutrition,
  getTodayWorkout,
  getTrainedToday,
  isScheduledRestDay,
  isUnplannedDay,
  weekStrip,
  weekSummary,
  type HomeNutrition,
  type StripDay,
  type TodayWorkout,
  type WeekSummary,
  type TrainedToday,
  monthWeeks,
  type MonthWeeks,
} from '../../src/db/home.js';
import { getExecutor } from '../../src/db/provider.js';
import { localDate } from '../../src/db/schedule.js';
import { getWorkoutStreak } from '../../src/db/workouts.js';
import { startWorkoutFromState } from '../../src/workout/startWorkout.effect.js';
import { syncWorkoutReminders } from '../../src/reminders/sync.js';
import { hapticLight } from '../../src/haptics.js';
import { useTheme } from '../../src/ThemeProvider.js';
import { radius, type ColorPalette } from '../../src/theme.js';
import { Glyph } from '../../src/components/Glyph.js';

interface HomeData {
  workout: TodayWorkout | null;
  strip: StripDay[];
  summary: WeekSummary;
  monthWeeks: MonthWeeks;
  nutrition: HomeNutrition;
  /**
   * Today was deliberately marked as a rest day, as opposed to there being no plan at all.
   *
   * `getTodayWorkout` returns null for both, and they deserve opposite screens: one is the plan
   * working, the other is an invitation to make one.
   */
  restDay: boolean;
  /**
   * Today was left empty on a calendar that is otherwise in use — the third reason there is no
   * workout to show, and the only one of the three that is nobody's decision.
   */
  unplanned: boolean;
  trained: TrainedToday | null;
}

export default function TodayScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { scrollRef, onScroll } = useFieldAboveKeyboard();
  const { onScroll: onTabBarScroll } = useTabBarScroll();
  // Both want the scroll event: the keyboard helper tracks the offset, the bar hides on it.
  const onScrollCombined = useCallback(
    (event: Parameters<typeof onScroll>[0]) => {
      onScroll(event);
      onTabBarScroll(event);
    },
    [onScroll, onTabBarScroll],
  );
  const userId = useCurrentUserId();
  const { session } = useAuth();
  // The reader's own name and face at the top of their own screen — the picture from the profile
  // page, the name from the address they signed in with.
  const displayName = (session?.user.email ?? '').split('@')[0] ?? '';
  const avatarUri = useAvatar(userId);
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [data, setData] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const db = await getExecutor();
      const [workout, strip, summary, weeks, nutrition, restDay, unplanned, trained, streak] =
        await Promise.all([
          getTodayWorkout(db, userId),
          weekStrip(db, userId),
          weekSummary(db, userId),
          monthWeeks(db, userId),
          getHomeNutrition(db, userId),
          isScheduledRestDay(db, userId),
          isUnplannedDay(db, userId),
          getTrainedToday(db, userId),
          // Only the widget shows this; the strip above says the same thing in a way you can count.
          getWorkoutStreak(db, userId),
        ]);
      setData({
        workout,
        strip,
        summary,
        monthWeeks: weeks,
        nutrition,
        restDay,
        unplanned,
        trained,
      });
      setFailed(false);

      // Leave the home-screen widget something to show. Not awaited: a launcher label must never
      // hold up the screen it was read from.
      writeWidgetSnapshot({
        today: workout
          ? {
              title: workout.dayName,
              detail: t('home.workoutMeta', {
                exercises: workout.exerciseCount,
                sets: workout.setCount,
                minutes: workout.estimatedMinutes,
              }),
              action: t('home.startWorkout'),
            }
          : null,
        week: weekForWidget(
          {
            trained: weeks.thisWeek.trained,
            target: weeks.thisWeek.target,
            streakDays: streak.currentDays,
          },
          {
            caption: t('widget.weekCaption'),
            streak: (days) => t('widget.weekStreak', { count: days }),
          },
        ),
      });
      // After a workout this drops today's reminder; on launch it extends the month ahead.
      void syncWorkoutReminders(db, userId, {
        title: t('settings.workoutReminderNotification'),
        channel: t('settings.workoutReminderTitle'),
      });
    } catch {
      setFailed(true);
    }
  }, [userId, t]);

  // On focus, not just on mount: finishing a workout on another tab changes every number here.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // And when a sync brings down something logged on another device while this is showing.
  useEffect(() => onRowsPulled(() => void load()), [load]);

  const { syncNow } = useSync();
  // Pulling down means "is this current?", and the honest answer includes the cloud: a plan a
  // coach changed, a workout logged on another phone. So it syncs first and then redraws from
  // the database. A sync that fails still leaves the reload — the pull never does nothing.
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void syncNow()
      .catch(() => null)
      .then(() => load())
      .finally(() => setRefreshing(false));
  }, [load, syncNow]);

  /**
   * Open today's planned workout, already populated.
   *
   * This used to only navigate, which left the user on the Workouts tab facing a Start button
   * and an empty session — the plan was named on the card they had just tapped and then not
   * carried across. `getTodayWorkout` already resolves which plan day today is, so starting it
   * here is what the card was always promising.
   *
   * An already-open session wins: starting a second would strand the first unfinished, and
   * resuming is what someone returning mid-workout expects anyway.
   */
  const startPlanDay = useCallback(
    (planDayId: string | null | undefined) => {
      void hapticLight();
      void (async () => {
        await startWorkoutFromState(await getExecutor(), userId, planDayId);
      })();
    },
    [userId],
  );

  // Reuse the workout already loaded for this screen rather than reading it again.
  const startWorkout = useCallback(
    () => startPlanDay(data?.workout?.planDayId),
    [startPlanDay, data],
  );

  return (
    // This screen had nothing to type into until the water card grew a field for an amount of
    // one's own. The card is the last thing on the page, which is exactly where a keyboard
    // draws: `KeyboardSafe` makes the room under it, and the hook scrolls the field into it.
    <KeyboardSafe>
      <ScrollView
        ref={scrollRef}
        onScroll={onScrollCombined}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingTop: 8, paddingBottom: insets.bottom + 28 },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
      >
        <GreetingRow
          greeting={t(greetingKey(new Date()))}
          date={formatDate(new Date(), i18n.language)}
          name={displayName}
          avatarUri={avatarUri}
          onOpenProfile={() => router.push('/profile')}
        />

        {/* Nothing, unless a sync has failed. See SyncTrouble. */}
        <SyncTrouble />

        {failed ? (
          <ErrorPanel onRetry={() => void load()} />
        ) : !data ? (
          <LoadingPanel />
        ) : (
          <>
            {data.trained ? (
              /* Training today outranks the invitation to train. The card used to go on offering
               to start a workout that had just been finished, because the screen worked out
               which workout today calls for and never asked whether it had happened. */
              <>
                <FadeSlideIn index={0}>
                  <TrainedTodayCard
                    trained={data.trained}
                    onOpen={() =>
                      router.push({
                        pathname: '/session/[id]',
                        params: { id: data.trained!.sessionId },
                      })
                    }
                    onStartAnother={startWorkout}
                  />
                </FadeSlideIn>
                {/* A second workout planned for today stays on offer after the first is done.
                  Without this, finishing the morning session hid the evening one until
                  tomorrow, which is exactly the day it was not planned for. */}
                {data.workout ? (
                  <FadeSlideIn index={1}>
                    <TodayWorkoutCard workout={data.workout} onStart={startPlanDay} />
                  </FadeSlideIn>
                ) : null}
                <FadeSlideIn index={1}>
                  <StreakCard days={data.strip} monthWeeks={data.monthWeeks} />
                </FadeSlideIn>
                <FadeSlideIn index={2}>
                  <WeekSummaryRow summary={data.summary} />
                </FadeSlideIn>
              </>
            ) : data.workout ? (
              <>
                {/* Staggered in the order they are read: what to train, then the streak that argues
                  for doing it, then the week behind it. */}
                <FadeSlideIn index={0}>
                  <TodayWorkoutCard workout={data.workout} onStart={startPlanDay} />
                </FadeSlideIn>
                <FadeSlideIn index={1}>
                  <StreakCard days={data.strip} monthWeeks={data.monthWeeks} />
                </FadeSlideIn>
                <FadeSlideIn index={2}>
                  <WeekSummaryRow summary={data.summary} />
                </FadeSlideIn>
              </>
            ) : data.restDay ? (
              /* A scheduled rest day keeps the streak strip and the week's numbers — they say the
               week is going fine, which is the reassurance a rest day wants — and drops only
               the invitation to train. */
              <>
                <FadeSlideIn index={0}>
                  <RestDayCard />
                </FadeSlideIn>
                <FadeSlideIn index={1}>
                  <StreakCard days={data.strip} monthWeeks={data.monthWeeks} />
                </FadeSlideIn>
                <FadeSlideIn index={2}>
                  <WeekSummaryRow summary={data.summary} />
                </FadeSlideIn>
              </>
            ) : data.unplanned ? (
              /* Nothing was put on today. Said as that, with the week's numbers kept — the same
               shape as a rest day, because like a rest day it is an ordinary day in a plan that
               exists, not the first screen of someone who has no plan. */
              <>
                <FadeSlideIn index={0}>
                  <UnplannedDayCard
                    onPlan={() => router.push('/(tabs)/plan')}
                    onStartEmpty={startWorkout}
                  />
                </FadeSlideIn>
                <FadeSlideIn index={1}>
                  <StreakCard days={data.strip} monthWeeks={data.monthWeeks} />
                </FadeSlideIn>
                <FadeSlideIn index={2}>
                  <WeekSummaryRow summary={data.summary} />
                </FadeSlideIn>
              </>
            ) : (
              <EmptyPanel
                onStartEmpty={startWorkout}
                onPickPlan={() => router.push('/(tabs)/plan')}
              />
            )}

            {/* The five places worth reaching in one tap, under the training block: what to do
              today comes first, and these are what follows it. */}
            <FadeSlideIn index={3}>
              <QuickActions
                actions={[
                  {
                    key: 'workout',
                    label: t('tabs.workout'),
                    Glyph: Barbell,
                    onPress: startWorkout,
                    primary: true,
                  },
                  {
                    key: 'plan',
                    label: t('tabs.plan'),
                    Glyph: CalendarBlank,
                    onPress: () => router.push('/(tabs)/plan'),
                  },
                  {
                    key: 'nutrition',
                    label: t('profileScreen.nutrition'),
                    Glyph: ForkKnife,
                    onPress: () => router.push('/nutrition'),
                  },
                  {
                    key: 'metrics',
                    label: t('profileScreen.metrics'),
                    Glyph: Scales,
                    onPress: () => router.push('/metrics'),
                  },
                  {
                    key: 'coach',
                    label: t('profileScreen.coach'),
                    Glyph: Sparkle,
                    onPress: () => router.push('/coach'),
                  },
                ]}
              />
            </FadeSlideIn>

            {/*
            Below the training block, and outside the `data.workout` branch on purpose: a rest day
            still has a calorie target and a weight to watch, and hiding them on the days someone
            is most likely to eat off plan would be exactly backwards.

            Withheld only from a genuinely brand-new account, where there is neither a weigh-in
            nor a profile to compute from — the empty state above is deliberately two ways in and
            not a dashboard, and two blank cards under it would undo that.
          */}
            {data.workout || data.trained || hasBodyData(data.nutrition) ? (
              <>
                <FadeSlideIn index={data.workout ? 3 : 0}>
                  <WeightTrendCard
                    latestKg={data.nutrition.latestKg}
                    ratePerWeek={data.nutrition.ratePerWeek}
                    points={data.nutrition.weightPoints}
                    readings={data.nutrition.weighIns}
                    onPress={() => router.push('/metrics')}
                  />
                </FadeSlideIn>
                <FadeSlideIn index={data.workout ? 4 : 1}>
                  <NutritionCard
                    targets={data.nutrition.targets}
                    onPress={() => router.push('/metrics')}
                  />
                </FadeSlideIn>
                {/* Today's water, where it can be added to without going anywhere: it is logged
                  a glass at a time, many times a day. */}
                <FadeSlideIn index={data.workout ? 5 : 2}>
                  <WaterCard date={localDate(new Date())} />
                </FadeSlideIn>
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardSafe>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Heights matched to the real cards — 186 / 96 / 120 — so the content that arrives lands where
 * the placeholder was instead of shoving the page around as it loads.
 */
function LoadingPanel() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.loading}>
      <Skeleton style={[styles.skeletonCard, { height: 186 }]} />
      <Skeleton style={[styles.skeletonCard, { height: 96 }]} delay={200} />
      <Skeleton style={[styles.skeletonCard, { height: 120 }]} delay={400} />
    </View>
  );
}

/** No fake data and no zeroed stat cards — a new user is offered two ways in, not a dashboard. */
function EmptyPanel({
  onStartEmpty,
  onPickPlan,
}: {
  onStartEmpty: () => void;
  onPickPlan: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.stateGroup}>
      <View style={styles.emptyPanel}>
        <Glyph icon={Barbell} style={styles.emptyGlyph} weight="duotone" />
        <Text style={styles.emptyTitle}>{t('home.emptyTitle')}</Text>
        <Text style={styles.emptyBody}>{t('home.emptyBody')}</Text>
      </View>
      <Pressable
        onPress={onStartEmpty}
        accessibilityRole="button"
        style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
      >
        <Text style={styles.primaryLabel}>{t('home.startEmpty')}</Text>
      </Pressable>
      <Pressable
        onPress={onPickPlan}
        accessibilityRole="button"
        style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
      >
        <Text style={styles.secondaryLabel}>{t('home.pickPlan')}</Text>
      </Pressable>
    </View>
  );
}

function ErrorPanel({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.errorPanel}>
      <Text style={styles.errorTitle}>{t('home.errorTitle')}</Text>
      {/* The reassurance is the point of this panel. Everything on this screen is read from the
          phone, so a failure here never means training was lost — say so before they wonder. */}
      <Text style={styles.errorBody}>{t('home.errorBody')}</Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
      >
        <Text style={styles.retryLabel}>{t('common.retry')}</Text>
      </Pressable>
    </View>
  );
}

/* -------------------------------------------------------------------------- */

/** Is there anything for the weight and nutrition cards to say yet? */
function hasBodyData(nutrition: HomeNutrition): boolean {
  return nutrition.latestKg !== null || nutrition.targets.ok;
}

function greetingKey(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'home.greetingMorning';
  if (hour < 18) return 'home.greetingAfternoon';
  return 'home.greetingEvening';
}

function formatDate(now: Date, language: string): string {
  return now.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' });
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create({
    screen: { flex: 1 },
    content: { paddingHorizontal: 20, gap: 18 },

    loading: { gap: 14 },
    skeletonCard: {
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
    },
    stateGroup: { gap: 16 },

    emptyPanel: {
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderStyle: 'dashed',
      borderRadius: radius.lg,
      paddingVertical: 34,
      paddingHorizontal: 22,
      alignItems: 'center',
      gap: 10,
    },
    emptyGlyph: { fontSize: 34, color: colors.accent },
    emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '500', textAlign: 'center' },
    emptyBody: {
      color: colors.textMuted,
      fontSize: 14,
      lineHeight: 21,
      textAlign: 'center',
      maxWidth: 320,
    },

    primaryButton: {
      minHeight: 56,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryLabel: { color: colors.accent, fontSize: 16, fontWeight: '500' },
    secondaryButton: {
      minHeight: 48,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryLabel: { color: colors.text, fontSize: 16 },
    pressed: { opacity: 0.7 },

    errorPanel: {
      borderWidth: 1,
      borderColor: colors.danger,
      backgroundColor: colors.dangerSoft,
      borderRadius: radius.lg,
      padding: 20,
      gap: 10,
    },
    errorTitle: { color: colors.danger, fontSize: 16, fontWeight: '500', textAlign: 'auto' },
    errorBody: { color: colors.textMuted, fontSize: 14, lineHeight: 21, textAlign: 'auto' },
    retryButton: {
      alignSelf: 'flex-start',
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 18,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    retryLabel: { color: colors.accent, fontSize: 14, fontWeight: '500' },
  });
