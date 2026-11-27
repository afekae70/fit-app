/**
 * The floating bar at the bottom: four tabs, the chosen one wearing a filled pill.
 *
 * ## The pill lives inside its own tab
 *
 * It used to be one pill that slid along the bar, and it was wrong twice. First it computed each
 * slot from the bar's width and flipped direction on `I18nManager.isRTL` — a flag this app leaves
 * false even in Hebrew, because the layout is mirrored with Yoga's `direction` instead — so it sat
 * under the last tab and slid off screen. Then it read each tab's `onLayout` frame, whose `x` is
 * measured from the row's own start edge: in Hebrew that is the right, while `translateX` moves
 * from the left, so the pill landed on Home while Progress was open. Measuring in window
 * coordinates was a third guess at the same question.
 *
 * So the highlight is now a child of the tab it marks. There is no coordinate left to get wrong:
 * the pill is where its tab is, in any layout direction and at any screen width. It costs the
 * slide — a pill that travels cannot also be four pills — and that trade is worth making for the
 * one control whose entire job is to say, unambiguously, which of four screens you are on.
 *
 * It still moves: the pill springs up behind the glyph as its tab takes focus and fades as it
 * loses it. Transform and opacity only, so it stays on the native driver; nothing here animates
 * colour, which cannot go native and must never share a node with something that does.
 *
 * ## The notch
 *
 * The slab is drawn, not boxed: an SVG pill with a curved notch cut into the middle of its top
 * edge, and the raised "+" (CenterMenu) sitting in it (the owner, 2026-11-27, styles 3 and 7 of a
 * reel of tab bars). The middle of the row is a real gap the width of the notch, so the "+" has a
 * place of its own between the second and third tabs instead of being laid over their join.
 *
 * It used to be frosted glass (`expo-blur` under a wash of the surface colour). A blur is a native
 * view that clips only to a rectangle with rounded corners, so it cannot follow a notch: it would
 * fill the cut-out with frosting and the shape would vanish. The slab is now nearly opaque
 * instead — what the heavy wash over the blur already was in practice, since at two thirds the
 * progress chart's violet bars read straight through it as a smear.
 */

import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Pressable } from './Pressable.js';
import { Text } from './Text.js';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Barbell, CalendarBlank, ChartBar, House, type Icon } from 'phosphor-react-native';

import { CenterMenu } from './CenterMenu.js';
import { useTabBarScroll } from './TabBarScroll.js';
import { hapticLight } from '../haptics.js';
import { useTheme } from '../ThemeProvider.js';
import { radius, type ColorPalette } from '../theme.js';

/** The glyph for each route, by the file name the route comes from. */
const GLYPHS: Record<string, Icon> = {
  index: House,
  workouts: Barbell,
  plan: CalendarBlank,
  progress: ChartBar,
};

const BAR_HEIGHT = 64;
const SIDE_MARGIN = 14;
/** The notch: its radius around the "+", how deep it dips, and how far its shoulders run. */
const NOTCH_RADIUS = 34;
const NOTCH_DEPTH = 32;
const NOTCH_SHOULDER = 16;
/** The gap in the row the notch sits in: wide enough that no label runs under its curve. */
const NOTCH_GAP = 84;
/** Room under the slab for its drawn shadow. */
const SHADOW_ROOM = 14;

/**
 * The slab's outline for a given width: a full pill, its top edge dipping into the notch at the
 * centre. Symmetric, so it needs no flip for right-to-left.
 */
export function notchedSlabPath(width: number, height = BAR_HEIGHT): string {
  const r = height / 2;
  const cx = width / 2;
  const R = NOTCH_RADIUS;
  const D = NOTCH_DEPTH;
  const S = NOTCH_SHOULDER;
  return [
    `M ${r} 0`,
    `L ${cx - R - S} 0`,
    `C ${cx - R - 2} 0 ${cx - R + 2} ${D} ${cx} ${D}`,
    `C ${cx + R - 2} ${D} ${cx + R + 2} 0 ${cx + R + S} 0`,
    `L ${width - r} 0`,
    `A ${r} ${r} 0 0 1 ${width - r} ${height}`,
    `L ${r} ${height}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    'Z',
  ].join(' ');
}

export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const [barWidth, setBarWidth] = useState(0);
  const s = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const barBottom = Math.max(insets.bottom, 10);

  // The whole bar — tabs and the raised "+" together — slides off as one. It translates down far
  // enough to clear the button that overhangs its top edge; the scrim inside CenterMenu is left
  // where it is, full-screen. Transform only, native-driven, so it never mixes drivers on a node.
  const { hidden } = useTabBarScroll();
  const translateY = hidden.interpolate({
    inputRange: [0, 1],
    outputRange: [0, barBottom + BAR_HEIGHT + 40],
  });

  return (
    <>
    <Animated.View
      style={[s.bar, { bottom: barBottom, height: BAR_HEIGHT, transform: [{ translateY }] }]}
      onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
    >
      {/* The slab itself, notch and all. Drawn once the bar knows its width. */}
      {barWidth > 0 ? (
        <Svg
          width={barWidth}
          height={BAR_HEIGHT + SHADOW_ROOM}
          style={s.slab}
          pointerEvents="none"
        >
          {/* A soft shadow under the slab, drawn: Android casts none for a view with no
              background, and iOS's would not follow the notch any better. */}
          <Path d={notchedSlabPath(barWidth)} fill={colors.shadow} fillOpacity={0.18} translateY={10} />
          <Path d={notchedSlabPath(barWidth)} fill={colors.shadow} fillOpacity={0.22} translateY={4} />
          <Path
            d={notchedSlabPath(barWidth)}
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
          {/* The notch's share of the row, between the second tab and the third. */}
          {index === Math.ceil(state.routes.length / 2) ? <View style={s.notchGap} /> : null}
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
            <Pill focused={focused} styles={s} />
            <Glyph
              size={21}
              color={focused ? colors.accent : colors.textMuted}
              weight={focused ? 'fill' : 'regular'}
            />
            <Text style={[s.label, focused && s.labelOn]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
          </Fragment>
        );
      })}
    </Animated.View>
    {/* The "+" launcher, its speed-dial and the scrim mount here, as a sibling of the bar, so the
        scrim can fill the whole screen (the bar's own slab clips to its corners). The launcher
        takes the same translate as the bar so the "+" hides and returns with it; the scrim does
        not. */}
    <CenterMenu barBottom={barBottom} barHeight={BAR_HEIGHT} translateY={translateY} />
    </>
  );
}

/** The filled shape behind the chosen tab, springing up as it takes focus. */
function Pill({
  focused,
  styles: s,
}: {
  focused: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  const shown = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(shown, {
      toValue: focused ? 1 : 0,
      useNativeDriver: true,
      friction: 7,
      tension: 90,
    }).start();
  }, [focused, shown]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        s.pill,
        {
          opacity: shown,
          transform: [{ scale: shown.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
        },
      ]}
    />
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    bar: ViewStyle;
    notchGap: ViewStyle;
    slab: ViewStyle;
    pill: ViewStyle;
    tab: ViewStyle;
    label: TextStyle;
    labelOn: TextStyle;
  }>({
    bar: {
      position: 'absolute',
      insetInlineStart: SIDE_MARGIN,
      insetInlineEnd: SIDE_MARGIN,
      flexDirection: 'row',
      alignItems: 'center',
      // No fill, border or clip of its own: the slab is the SVG path, which a box cannot follow
      // into the notch, and its shadow is drawn with it.
    },
    notchGap: { width: NOTCH_GAP },
    slab: { position: 'absolute', top: 0, start: 0 },
    // Inset from its own tab rather than sized in pixels: the four share the bar evenly at any
    // width, and the pill simply takes whatever share its tab was given.
    pill: {
      position: 'absolute',
      top: 7,
      bottom: 7,
      start: 4,
      end: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.accentSoft,
    },
    tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: '100%' },
    label: { color: colors.textMuted, fontSize: 10 },
    labelOn: { color: colors.accent, fontWeight: '700' },
  });
