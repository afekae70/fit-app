/**
 * The pinned card above the workout in focus mode: where you are, and a dot for every exercise.
 *
 * It stays put while the exercise under it changes — the card does not scroll with the sets, and
 * when the workout moves on, its contents slide across to the new exercise rather than the whole
 * card being replaced. That is the "sticky" pattern the owner picked (2026-11-27): one fixed frame,
 * content swapping inside it, a row of dots saying how far along it is.
 *
 * Left to right in every language, like the swipe under it: the next exercise is the dot to the
 * right, and its contents arrive from the right. A workout is a sequence in time; see the
 * filmstrip comment in workouts.tsx for why it does not mirror into Hebrew.
 *
 * Only `opacity` and `transform` animate, both on the native driver, on one node that animates
 * nothing else (CLAUDE.md, driver modes). The dots change width without animating it, for the
 * same reason: width is a layout property and cannot ride the native driver.
 */

import type { ExerciseSeed } from '@fit/shared/catalog';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '../../ThemeProvider.js';
import { radius, shadow, type ColorPalette } from '../../theme.js';
import { ExerciseVisual } from '../ExerciseVisual.js';
import { Pressable } from '../Pressable.js';
import { Text } from '../Text.js';

export interface NowStation {
  key: string;
  seed: ExerciseSeed | undefined;
  /** The exercise's name; a superset's names joined with " + ". */
  label: string;
  done: boolean;
  doneSets: number;
  totalSets: number;
}

const THUMB = 46;
/** How far the new contents travel in from the side, in points. */
const ENTER_FROM = 56;

export function StationNowCard({
  stations,
  active,
  onSelect,
}: {
  stations: readonly NowStation[];
  active: number;
  onSelect: (index: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  const enterX = useRef(new Animated.Value(0)).current;
  const enterOpacity = useRef(new Animated.Value(1)).current;
  const shown = useRef(active);

  useEffect(() => {
    const previous = shown.current;
    shown.current = active;
    if (previous === active) return;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return;
      enterX.setValue(active > previous ? ENTER_FROM : -ENTER_FROM);
      enterOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(enterX, { toValue: 0, useNativeDriver: true, friction: 9, tension: 70 }),
        Animated.timing(enterOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    });
    return () => {
      cancelled = true;
    };
  }, [active, enterX, enterOpacity]);

  const station = stations[active];
  if (!station) return null;

  return (
    <View style={s.card}>
      {stations.length > 1 ? (
        <View style={s.dots} accessibilityRole="tablist">
          {stations.map((item, index) => {
            const current = index === active;
            return (
              <Pressable
                key={item.key}
                onPress={() => onSelect(index)}
                hitSlop={{ top: 10, bottom: 10, left: 3, right: 3 }}
                accessibilityRole="tab"
                accessibilityState={{ selected: current }}
                accessibilityLabel={`${t('workout.stationOf', { current: index + 1, total: stations.length })}: ${item.label}`}
                style={[s.dot, item.done && s.dotDone, current && s.dotCurrent]}
              />
            );
          })}
        </View>
      ) : null}

      <Animated.View
        style={[s.row, { opacity: enterOpacity, transform: [{ translateX: enterX }] }]}
        accessibilityLiveRegion="polite"
      >
        <View style={s.thumb}>
          {station.seed ? <ExerciseVisual exercise={station.seed} height={THUMB} /> : null}
        </View>
        <View style={s.text}>
          <Text style={s.count} numberOfLines={1}>
            {t('workout.stationOf', { current: active + 1, total: stations.length })}
          </Text>
          <Text style={s.name} numberOfLines={1}>
            {station.label}
          </Text>
        </View>
        {station.totalSets > 0 ? (
          <View style={s.sets}>
            <Text style={s.setsValue}>
              {station.doneSets}/{station.totalSets}
            </Text>
            <Text style={s.setsLabel}>{t('workout.nowSets')}</Text>
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    card: ViewStyle;
    dots: ViewStyle;
    dot: ViewStyle;
    dotDone: ViewStyle;
    dotCurrent: ViewStyle;
    row: ViewStyle;
    thumb: ViewStyle;
    text: ViewStyle;
    count: TextStyle;
    name: TextStyle;
    sets: ViewStyle;
    setsValue: TextStyle;
    setsLabel: TextStyle;
  }>({
    card: {
      backgroundColor: colors.glass,
      borderColor: colors.accentBorder,
      borderWidth: 1,
      borderRadius: radius.lg,
      paddingHorizontal: 12,
      paddingTop: 10,
      paddingBottom: 10,
      gap: 9,
      overflow: 'hidden',
      ...shadow(colors.shadow).floating,
    },
    dots: { flexDirection: 'row', direction: 'ltr', justifyContent: 'center', gap: 5 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.surfaceHigh },
    dotDone: { backgroundColor: colors.accentBorder },
    dotCurrent: { width: 24, backgroundColor: colors.accent },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    thumb: { width: THUMB, height: THUMB, borderRadius: radius.md, overflow: 'hidden' },
    text: { flex: 1, gap: 1 },
    count: { color: colors.accentLift, fontSize: 12, textAlign: 'auto' },
    name: { color: colors.text, fontSize: 16, fontWeight: '600', textAlign: 'auto' },
    sets: { alignItems: 'center' },
    setsValue: {
      color: colors.textSecondary,
      fontSize: 14,
      fontWeight: '600',
      fontVariant: ['tabular-nums'],
    },
    setsLabel: { color: colors.textMuted, fontSize: 11 },
  });
