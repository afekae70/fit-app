/**
 * Rep targets: the number of reps at which a lift is ready for more weight — one for every
 * exercise, and an exercise's own where it should differ (`db/repTargets.ts`).
 *
 * Opened from the "Time to add weight" card on the Progress tab. Every change is written at once
 * and the screen reloads from the database, like everything else in the app.
 *
 * The exercises are listed most used first, and any other one can be added from the catalogue
 * through the exercise picker, which hands its choice back as the `addExercise` param.
 */

import { EXERCISE_BY_KEY } from '@fit/shared/catalog';
import { router, useLocalSearchParams } from 'expo-router';
import { Barbell, Minus, Plus, Target } from 'phosphor-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '../src/auth/CurrentUserProvider.js';
import { Pressable } from '../src/components/Pressable.js';
import { RowDivider, SettingRow, SettingsSection } from '../src/components/settings/kit.js';
import { Text } from '../src/components/Text.js';
import { Hint, ScreenHeader } from '../src/components/ui.js';
import { listTrainedExercises } from '../src/db/progression.js';
import { getExecutor } from '../src/db/provider.js';
import { getRepTargets, setRepTarget, type RepTargets } from '../src/db/repTargets.js';
import { hapticLight } from '../src/haptics.js';
import { useTheme } from '../src/ThemeProvider.js';
import { fontSize, fontWeight, radius, spacing, type ColorPalette } from '../src/theme.js';

const MAX_REPS = 30;
/** Where a new target starts: the top of the usual hypertrophy range. */
const FIRST_TARGET = 12;

/** Only lifts loaded in kilograms: nothing else is ever told to add weight. */
const isWeighted = (key: string) => {
  const seed = EXERCISE_BY_KEY.get(key);
  return seed !== undefined && (seed.loadType ?? 'weight_reps') === 'weight_reps';
};

export default function RepTargetsScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const userId = useCurrentUserId();
  const isHebrew = i18n.language === 'he';

  const { addExercise } = useLocalSearchParams<{ addExercise?: string }>();
  const [targets, setTargets] = useState<RepTargets | null>(null);
  /** Workouts each trained exercise was done in, most used first. */
  const [usage, setUsage] = useState<{ key: string; count: number }[]>([]);

  useEffect(() => {
    void (async () => {
      const db = await getExecutor();
      setTargets(await getRepTargets(db, userId));
      const trained = await listTrainedExercises(db, userId);
      setUsage(
        trained
          .filter((row) => isWeighted(row.exercise_key))
          .map((row) => ({ key: row.exercise_key, count: row.session_count }))
          .sort((a, b) => b.count - a.count),
      );
    })();
  }, [userId]);

  const save = useCallback(
    async (exerciseKey: string | null, reps: number | null) => {
      hapticLight();
      const db = await getExecutor();
      await setRepTarget(db, userId, exerciseKey, reps);
      setTargets(await getRepTargets(db, userId));
    },
    [userId],
  );

  // An exercise back from the picker gets its own target, starting at the general one.
  const handledPick = useRef<string | null>(null);
  useEffect(() => {
    if (!addExercise || !targets || handledPick.current === addExercise) return;
    handledPick.current = addExercise;
    router.setParams({ addExercise: '' });
    if (isWeighted(addExercise)) {
      void save(addExercise, targets.byExercise[addExercise] ?? targets.defaultReps ?? FIRST_TARGET);
    }
  }, [addExercise, save, targets]);

  const nameOf = (key: string) => {
    const seed = EXERCISE_BY_KEY.get(key);
    return seed ? (isHebrew ? seed.nameHe : seed.nameEn) : key;
  };

  if (!targets) return null;
  const general = targets.defaultReps;
  const counts = new Map(usage.map((row) => [row.key, row.count]));
  // Most used first; added ones with no workouts yet after them, just above the add button.
  const exercises = [
    ...usage.map((row) => row.key),
    ...Object.keys(targets.byExercise).filter((key) => !counts.has(key) && isWeighted(key)),
  ];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: spacing.lg, paddingBottom: insets.bottom + spacing.xxl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title={t('repTarget.title')} />
      <Hint>{t('repTarget.intro')}</Hint>

      <SettingsSection icon={Target} title={t('repTarget.defaultTitle')} index={0}>
        <SettingRow label={general === null ? t('repTarget.notSet') : t('repTarget.reps', { count: general })}>
          {general === null ? (
            <Chip label={t('repTarget.turnOn')} onPress={() => void save(null, FIRST_TARGET)} styles={styles} />
          ) : (
            <RepStepper
              value={general}
              label={t('repTarget.stepper', { name: t('repTarget.defaultTitle') })}
              onChange={(reps) => void save(null, reps)}
              styles={styles}
              colors={colors}
            />
          )}
        </SettingRow>
        {general !== null ? (
          <Chip label={t('repTarget.turnOff')} onPress={() => void save(null, null)} styles={styles} />
        ) : null}
      </SettingsSection>

      <SettingsSection
        icon={Barbell}
        title={t('repTarget.perExercise')}
        hint={t('repTarget.perExerciseHint')}
        index={1}
      >
        {exercises.map((key, i) => {
          const own = targets.byExercise[key];
          const parts = counts.has(key) ? [t('progress.workoutCount', { count: counts.get(key) })] : [];
          if (own === undefined) {
            parts.push(general === null ? t('repTarget.notSet') : t('repTarget.usesDefault', { reps: general }));
          }
          const hint = parts.length > 0 ? parts.join(' · ') : undefined;
          return (
            <View key={key}>
              {i > 0 ? <RowDivider /> : null}
              <SettingRow label={nameOf(key)} hint={hint}>
                {own === undefined ? (
                  <Chip
                    label={t('repTarget.setOwn')}
                    onPress={() => void save(key, general ?? FIRST_TARGET)}
                    styles={styles}
                  />
                ) : (
                  <View style={styles.ownControls}>
                    <RepStepper
                      value={own}
                      label={t('repTarget.stepper', { name: nameOf(key) })}
                      onChange={(reps) => void save(key, reps)}
                      styles={styles}
                      colors={colors}
                    />
                    <Chip label={t('repTarget.useDefault')} onPress={() => void save(key, null)} styles={styles} />
                  </View>
                )}
              </SettingRow>
            </View>
          );
        })}
        <Chip
          label={`+ ${t('workout.addExercise')}`}
          onPress={() =>
            router.push({ pathname: '/exercise-picker', params: { returnTo: '/rep-targets' } })
          }
          styles={styles}
        />
      </SettingsSection>
    </ScrollView>
  );
}

type Styles = ReturnType<typeof createStyles>;

function Chip({ label, onPress, styles }: { label: string; onPress: () => void; styles: Styles }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={8}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

/**
 * − n +. One adjustable control to a screen reader, so a swipe up or down changes the number
 * instead of landing on two separate buttons.
 */
function RepStepper({
  value,
  label,
  onChange,
  styles,
  colors,
}: {
  value: number;
  label: string;
  onChange: (reps: number) => void;
  styles: Styles;
  colors: ColorPalette;
}) {
  const { t } = useTranslation();
  const step = (delta: number) => {
    const next = Math.min(MAX_REPS, Math.max(1, value + delta));
    if (next !== value) onChange(next);
  };
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: 1, max: MAX_REPS, now: value, text: t('repTarget.reps', { count: value }) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <Pressable onPress={() => step(-1)} hitSlop={6} style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}>
        <Minus size={18} color={colors.text} weight="bold" />
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable onPress={() => step(1)} hitSlop={6} style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}>
        <Plus size={18} color={colors.text} weight="bold" />
      </Pressable>
    </View>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    screen: ViewStyle;
    content: ViewStyle;
    ownControls: ViewStyle;
    chip: ViewStyle;
    chipText: TextStyle;
    pressed: ViewStyle;
    stepper: ViewStyle;
    stepButton: ViewStyle;
    stepValue: TextStyle;
  }>({
    screen: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
    ownControls: { alignItems: 'flex-end', gap: spacing.xs },
    chip: {
      alignSelf: 'flex-start',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.accentSoft,
    },
    chipText: { fontSize: fontSize.sm, fontWeight: fontWeight.medium, color: colors.accent },
    pressed: { opacity: 0.7 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    stepButton: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceHigh,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepValue: {
      minWidth: 28,
      textAlign: 'center',
      fontSize: fontSize.lg,
      fontWeight: fontWeight.bold,
      color: colors.text,
    },
  });
