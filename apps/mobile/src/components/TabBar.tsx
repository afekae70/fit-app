/**
 * The floating bar at the bottom: four tabs and the "+" in the middle. The chosen tab's glyph
 * lifts out of the bar into a lit circle, and the bar's top edge dips into a curved notch under it.
 *
 * Asked for by the owner on 2026-11-27 from a reel of tab-bar styles: 3 (a centre button), 5
 * (hide on scroll, see TabBarScroll) and 7 (a curved notch, the active tab lifting into it). The
 * notch belongs to the chosen tab, so the "+" sits inside the bar rather than raised in a notch of
 * its own: a second notch around it would run into the first whenever a tab beside it is chosen.
 *
 * ## The lift lives inside its own tab
 *
 * The circle is a child of the tab it marks, as the old pill was, so it is wherever its tab is in
 * any layout direction. The pill that came before it went wrong twice by computing positions — off
 * `I18nManager.isRTL` (false in this app even in Hebrew; Yoga's `direction` mirrors the layout)
 * and off `onLayout` frames (measured from the row's start edge, not from the left) — and nothing
 * that a child can do is computed again here. It moves by transform and opacity on the native
 * driver only, never a colour (CLAUDE.md, driver modes); the glyph's colour simply switches.
 *
 * ## The notch is computed, and how
 *
 * The notch is part of the slab, which is one SVG path, so its position has to be a number. It is
 * worked out from the bar's width alone, never from a measurement: the tabs share the row evenly
 * around the fixed gap the "+" sits in, so each centre is arithmetic, and the row is mirrored by
 * the same rule the root layout uses (`isRtlLanguage`). It slides between tabs on a JS-driven value
 * that feeds no style — only the path's numbers — so no node mixes drivers.
 *
 * ## No glass
 *
 * The slab used to be frosted glass (`expo-blur`). A native blur clips only to a rounded rectangle,
 * so it would fill the notch with frosting and the shape would vanish. The slab is nearly opaque
 * instead, with its shadow drawn, since Android casts none for a view with no background.
 */

import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable.js';
import { Text } from './Text.js';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Barbell, CalendarBlank, ChartBar, House, type Icon } from 'phosphor-react-native';

import { CenterMenu } from './CenterMenu.js';
import { BAR_HEIGHT, CENTER_GAP, notchedSlabPath, tabCenterX } from './tabBarGeometry.js';
import { useReduceMotion } from './motion.js';
import { useTabBarScroll } from './TabBarScroll.js';
import { hapticLight } from '../haptics.js';
import { isRtlLanguage, type Language } from '../i18n/index.js';
import { useTheme } from '../ThemeProvider.js';
import { type ColorPalette } from '../theme.js';

/** The glyph for each route, by the file name the route comes from. */
const GLYPHS: Record<string, Icon> = {
  index: House,
  workouts: Barbell,
  plan: CalendarBlank,
  progress: ChartBar,
};

const SIDE_MARGIN = 14;
/** Room under the slab for its drawn shadow. */
const SHADOW_ROOM = 14;
/** The lifted circle, and how far its glyph rises: a little at rest, into the notch when chosen. */
const ORB = 48;
const ORB_REST = -8;
const ORB_LIFTED = -30;

export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const reduceMotion = useReduceMotion();
  const s = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const barBottom = Math.max(insets.bottom, 10);
  const rtl = isRtlLanguage(i18n.language as Language);
  const count = state.routes.length;

  const [barWidth, setBarWidth] = useState(0);
  const [notchX, setNotchX] = useState<number | null>(null);
  const notch = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const id = notch.addListener(({ value }) => setNotchX(value));
    return () => notch.removeListener(id);
  }, [notch]);

  // Slide the notch to the chosen tab; jump there on the first draw and under reduced motion.
  const target = barWidth > 0 ? tabCenterX(state.index, count, barWidth, rtl) : null;
  useEffect(() => {
    if (target === null) return;
    if (notchX === null || reduceMotion) {
      notch.setValue(target);
      return;
    }
    Animated.timing(notch, {
      toValue: target,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // feeds the path's numbers, never a style
    }).start();
    // notchX is only read to tell the first draw apart; following it would restart every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, reduceMotion, notch]);

  // The whole bar — tabs and the "+" together — slides off as one. Transform only, native-driven.
  const { hidden } = useTabBarScroll();
  const translateY = hidden.interpolate({
    inputRange: [0, 1],
    outputRange: [0, barBottom + BAR_HEIGHT + 40],
  });

  const path = barWidth > 0 && notchX !== null ? notchedSlabPath(barWidth, notchX) : null;

  return (
    <>
      <Animated.View
        style={[s.bar, { bottom: barBottom, height: BAR_HEIGHT, transform: [{ translateY }] }]}
        onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
      >
        {path ? (
          <Svg
            width={barWidth}
            height={BAR_HEIGHT + SHADOW_ROOM}
            style={s.slab}
            pointerEvents="none"
          >
            <Path d={path} fill={colors.shadow} fillOpacity={0.18} translateY={10} />
            <Path d={path} fill={colors.shadow} fillOpacity={0.22} translateY={4} />
            <Path
              d={path}
              fill={colors.surface}
              fillOpacity={0.97}
              stroke={colors.glassEdge}
              strokeWidth={1}
            />
          </Svg>
        ) : null}

        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const focused = state.index === index;
          const Glyph = GLYPHS[route.name] ?? House;

          return (
            <Fragment key={route.key}>
              {/* The "+"'s share of the row, between the second tab and the third. */}
              {index === Math.ceil(count / 2) ? <View style={s.centerGap} /> : null}
              <Pressable
                onPress={() => {
                  const event = navigation.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (focused || event.defaultPrevented) return;
                  void hapticLight();
                  navigation.navigate(route.name);
                }}
                onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                style={s.tab}
              >
                <Lift focused={focused} reduceMotion={reduceMotion} styles={s}>
                  <Glyph
                    size={21}
                    color={focused ? colors.bg : colors.textMuted}
                    weight={focused ? 'fill' : 'regular'}
                  />
                </Lift>
                <Text style={[s.label, focused && s.labelOn]} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            </Fragment>
          );
        })}
      </Animated.View>
      {/* The "+" launcher, its speed-dial and the scrim mount as a sibling of the bar, so the scrim
          can fill the whole screen. The launcher takes the bar's translate; the scrim does not. */}
      <CenterMenu barBottom={barBottom} barHeight={BAR_HEIGHT} translateY={translateY} />
    </>
  );
}

/** The glyph's circle: resting a little above centre, springing up into the notch when chosen. */
function Lift({
  focused,
  reduceMotion,
  styles: s,
  children,
}: {
  focused: boolean;
  reduceMotion: boolean;
  styles: ReturnType<typeof createStyles>;
  children: ReactNode;
}) {
  const lift = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    const toValue = focused ? 1 : 0;
    if (reduceMotion) lift.setValue(toValue);
    // A little overshoot, so the circle pops into the notch rather than sliding into it.
    else Animated.spring(lift, { toValue, useNativeDriver: true, friction: 6, tension: 110 }).start();
  }, [focused, reduceMotion, lift]);

  const translateY = lift.interpolate({ inputRange: [0, 1], outputRange: [ORB_REST, ORB_LIFTED] });
  const scale = lift.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });

  return (
    <Animated.View pointerEvents="none" style={[s.orb, { transform: [{ translateY }] }]}>
      <Animated.View style={[s.orbFill, { opacity: lift, transform: [{ scale }] }]} />
      {/* A View, not the bare glyph: on web the absolute fill paints above any unpositioned
          sibling, and a View there is position: relative, which puts the glyph back on top. */}
      <View>{children}</View>
    </Animated.View>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    bar: ViewStyle;
    centerGap: ViewStyle;
    slab: ViewStyle;
    tab: ViewStyle;
    orb: ViewStyle;
    orbFill: ViewStyle;
    label: TextStyle;
    labelOn: TextStyle;
  }>({
    bar: {
      position: 'absolute',
      insetInlineStart: SIDE_MARGIN,
      insetInlineEnd: SIDE_MARGIN,
      flexDirection: 'row',
      alignItems: 'center',
      // No fill, border or clip of its own: the slab is the SVG path, shadow and all.
    },
    centerGap: { width: CENTER_GAP },
    slab: { position: 'absolute', top: 0, left: 0 },
    tab: { flex: 1, alignItems: 'center', height: '100%' },
    orb: {
      position: 'absolute',
      top: BAR_HEIGHT / 2 - ORB / 2,
      width: ORB,
      height: ORB,
      alignItems: 'center',
      justifyContent: 'center',
    },
    orbFill: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: ORB / 2,
      backgroundColor: colors.accent,
      shadowColor: colors.accent,
      shadowOpacity: 0.45,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 8,
    },
    label: { position: 'absolute', bottom: 8, color: colors.textMuted, fontSize: 10 },
    labelOn: { color: colors.accent, fontWeight: '700' },
  });
