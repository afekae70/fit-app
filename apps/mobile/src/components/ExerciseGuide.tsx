/**
 * How to do an exercise: a looping demonstration, the steps, and a way out to a real video.
 *
 * The demonstration is the source's two photos — start position and end position — cross-faded
 * back and forth, which reads as the movement itself without shipping or streaming a video. Only
 * `opacity` animates, on the native driver, on a node that animates nothing else (see the driver
 * rule in CLAUDE.md). With reduce-motion on it holds the start position.
 *
 * Videos are not in the app: there is no free, licensable set of them. The button opens a YouTube
 * search for the exercise instead, in English because that is where the good form videos are.
 * An exercise shown a close variant's photo says so under it, and gets no steps (they would
 * describe the variant). The few with no photo at all keep the muscle map, and still get the button.
 */

import {
  exerciseGuideSteps,
  exerciseImageFrames,
  isSimilarImage,
  type ExerciseSeed,
} from '@fit/shared/catalog';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Linking,
  StyleSheet,
  View,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '../ThemeProvider.js';
import { radius, spacing, type ColorPalette } from '../theme.js';
import { ExerciseVisual } from './ExerciseVisual.js';
import { MuscleMap } from './MuscleMap.js';
import { Text } from './Text.js';
import { Button, Card, Hint, SectionTitle } from './ui.js';

const DEMO_HEIGHT = 220;
/** How long each position is held, and how long the change between them takes. */
const HOLD_MS = 900;
const FADE_MS = 350;

/** The YouTube search a "how-to video" button opens for this exercise. */
export function exerciseVideoSearchUrl(nameEn: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${nameEn} exercise proper form`)}`;
}

export function ExerciseGuide({ exercise, name }: { exercise: ExerciseSeed; name: string }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const frames = exerciseImageFrames(exercise.nameEn);
  const guide = exerciseGuideSteps(exercise.nameEn);
  const steps = guide ? (i18n.language === 'he' ? guide.he : guide.en) : [];

  return (
    <Card>
      <SectionTitle>{t('record.howTo')}</SectionTitle>
      {frames.length === 2 ? (
        <>
          <FrameLoop exercise={exercise} frames={frames} label={t('record.demoLabel', { name })} styles={s} />
          <Hint>{t(isSimilarImage(exercise.nameEn) ? 'record.similarHint' : 'record.demoHint')}</Hint>
        </>
      ) : (
        <ExerciseVisual exercise={exercise} height={DEMO_HEIGHT} />
      )}

      {steps.length > 0 ? (
        <View style={s.steps}>
          {steps.map((step, index) => (
            <View key={index} style={s.step}>
              <View style={s.stepNumber}>
                <Text style={s.stepNumberText}>{index + 1}</Text>
              </View>
              <Text style={s.stepText}>{step}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={s.video}>
        <Button
          variant="secondary"
          label={t('record.watchVideo')}
          sublabel={t('record.watchVideoHint')}
          onPress={() => void Linking.openURL(exerciseVideoSearchUrl(exercise.nameEn))}
        />
      </View>
    </Card>
  );
}

function FrameLoop({
  exercise,
  frames,
  label,
  styles: s,
}: {
  exercise: ExerciseSeed;
  frames: readonly string[];
  label: string;
  styles: ReturnType<typeof createStyles>;
}) {
  const end = useRef(new Animated.Value(0)).current;
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => alive && setReduceMotion(on));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  const ready = loaded >= 2 && !failed;
  useEffect(() => {
    if (!ready || reduceMotion) {
      end.setValue(0);
      return;
    }
    const fade = (toValue: number) =>
      Animated.timing(end, { toValue, duration: FADE_MS, useNativeDriver: true });
    const loop = Animated.loop(
      Animated.sequence([Animated.delay(HOLD_MS), fade(1), Animated.delay(HOLD_MS), fade(0)]),
    );
    loop.start();
    return () => loop.stop();
  }, [ready, reduceMotion, end]);

  const onLoad = () => setLoaded((count) => count + 1);
  const onError = () => setFailed(true);

  return (
    <View style={s.demo} accessible accessibilityRole="image" accessibilityLabel={label}>
      {/* Underneath until both photos are in, and left behind if either fails. */}
      <View style={s.layer}>
        <MuscleMap
          primaryMuscle={exercise.primaryMuscle}
          secondaryMuscles={exercise.secondaryMuscles}
          height={DEMO_HEIGHT - spacing.sm * 2}
        />
      </View>
      {failed ? null : (
        <>
          <Image
            source={{ uri: frames[0] }}
            style={[s.photo, !ready && s.hidden]}
            resizeMode="contain"
            onLoad={onLoad}
            onError={onError}
            accessibilityIgnoresInvertColors
          />
          <Animated.View style={[s.layer, { opacity: end }]} pointerEvents="none">
            <Image
              source={{ uri: frames[1] }}
              style={[s.photo, !ready && s.hidden]}
              resizeMode="contain"
              onLoad={onLoad}
              onError={onError}
              accessibilityIgnoresInvertColors
            />
          </Animated.View>
        </>
      )}
    </View>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    demo: ViewStyle;
    layer: ViewStyle;
    photo: ImageStyle;
    hidden: ImageStyle;
    steps: ViewStyle;
    step: ViewStyle;
    stepNumber: ViewStyle;
    stepNumberText: TextStyle;
    stepText: TextStyle;
    video: ViewStyle;
  }>({
    demo: {
      height: DEMO_HEIGHT,
      marginTop: spacing.sm,
      backgroundColor: colors.surfaceRaised,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.borderSubtle,
      overflow: 'hidden',
      justifyContent: 'center',
    },
    layer: { ...StyleSheet.absoluteFillObject, justifyContent: 'center' },
    photo: { width: '100%', height: '100%', backgroundColor: colors.surfaceRaised },
    hidden: { opacity: 0 },
    steps: { gap: 10, marginTop: spacing.md },
    step: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    stepNumber: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: colors.surfaceRaised,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    stepNumberText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
    stepText: { flex: 1, color: colors.text, fontSize: 16, lineHeight: 24, textAlign: 'auto' },
    video: { marginTop: spacing.md },
  });
