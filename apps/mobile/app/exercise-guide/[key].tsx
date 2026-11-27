/**
 * How an exercise is done, opened from the exercise card mid-workout.
 *
 * A sheet rather than the exercise's record screen: in the middle of a set the question is "how
 * do I do this", not "how have I been doing", so it shows only the guide — the looping
 * demonstration, the steps and the video button — and closes back onto the workout.
 */

import { EXERCISE_BY_KEY } from '@fit/shared/catalog';
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseGuide } from '../../src/components/ExerciseGuide.js';
import { ScreenHeader } from '../../src/components/ui.js';
import { useTheme } from '../../src/ThemeProvider.js';
import { spacing, type ColorPalette } from '../../src/theme.js';

export default function ExerciseGuideScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const { i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  const seed = key ? EXERCISE_BY_KEY.get(key) : undefined;
  const name = seed ? (i18n.language === 'he' ? seed.nameHe : seed.nameEn) : (key ?? '');

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={[s.content, { paddingTop: spacing.lg, paddingBottom: insets.bottom + spacing.xxl }]}
    >
      <ScreenHeader title={name} />
      {seed ? <ExerciseGuide exercise={seed} name={name} /> : null}
    </ScrollView>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{ screen: ViewStyle; content: ViewStyle }>({
    screen: { flex: 1, backgroundColor: colors.bg },
    content: { paddingHorizontal: 20, gap: 14 },
  });
