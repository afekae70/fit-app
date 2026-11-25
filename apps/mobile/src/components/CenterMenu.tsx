/**
 * The raised "+" in the middle of the bottom bar, and the speed-dial it opens.
 *
 * It is an action launcher, not a tab: it carries no route and never touches `state.routes`, so
 * the four tabs stay four. The button overlays the bar's horizontal centre — the dead gap between
 * the two middle tabs, where no glyph sits — so the row below is left exactly as it was.
 *
 * ## Where the scrim lives
 *
 * The whole thing mounts as a sibling of the bar, a direct child of the tab navigator's
 * full-screen container (see TabBar's fragment). That is the one place a dimming scrim can cover
 * the entire screen: it is absolute-filled against that container, painted after the bar so it
 * dims the bar too, with the button and the speed-dial painted after it so they stay bright above
 * the dim. Tapping the scrim, or the glyph once it is an "×", closes with no action.
 *
 * ## One driver, never mixed
 *
 * Everything here animates from a single `open` value (0→1) and only ever as transform or
 * opacity, so every node is native-driven and none carries a colour or layout value alongside —
 * the crash the project's hard rule guards against (see SegmentButton in ui.tsx) is impossible by
 * construction. The scrim's colour is a static black; only its opacity moves. The "+" becomes an
 * "×" by a 45° rotation of the one Plus glyph. Reduced motion snaps the value instead of springing.
 */

import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, StyleSheet, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { Barbell, ForkKnife, Plus, Scales, type Icon } from 'phosphor-react-native';

import { Pressable } from './Pressable.js';
import { useReduceMotion } from './motion.js';
import { useCurrentUserId } from '../auth/CurrentUserProvider.js';
import { getTodayWorkout } from '../db/home.js';
import { startSessionFromPlanDay } from '../db/plans.js';
import { getExecutor, newId } from '../db/provider.js';
import { getActiveSession } from '../db/workouts.js';
import { hapticLight } from '../haptics.js';
import { useTheme } from '../ThemeProvider.js';
import { radius, shadow, type ColorPalette } from '../theme.js';
import { resolveStartWorkout } from '../workout/startWorkout.js';

const BTN = 56;

export function CenterMenu({
  barBottom,
  barHeight,
  translateY,
}: {
  barBottom: number;
  barHeight: number;
  /** The bar's hide-on-scroll translate, so the launcher slides off with it. */
  translateY?: Animated.AnimatedInterpolation<number>;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const userId = useCurrentUserId();
  const reduceMotion = useReduceMotion();
  const s = useStyles(colors);

  const [open, setOpen] = useState(false);
  const anim = useRef(new Animated.Value(0)).current;

  const run = (toValue: number) => {
    if (reduceMotion) {
      anim.setValue(toValue);
      return;
    }
    Animated.spring(anim, { toValue, useNativeDriver: true, friction: 7, tension: 90 }).start();
  };

  const close = () => {
    setOpen(false);
    run(0);
  };
  const toggle = () => {
    void hapticLight();
    const next = !open;
    setOpen(next);
    run(next ? 1 : 0);
  };

  /** Mirrors the Today screen's startWorkout: resolve, create only for a plan day, then navigate. */
  const startWorkout = () => {
    close();
    void (async () => {
      const db = await getExecutor();
      const action = resolveStartWorkout({
        hasActiveSession: !!(await getActiveSession(db, userId)),
        planDayId: (await getTodayWorkout(db, userId))?.planDayId,
      });
      if (action.kind === 'start-plan-day') {
        await startSessionFromPlanDay(db, userId, newId, action.planDayId);
      }
      router.push('/(tabs)/workouts');
    })();
  };

  const go = (path: '/metrics' | '/food') => () => {
    close();
    router.push(path);
  };

  const actions: { key: string; label: string; Glyph: Icon; onPress: () => void }[] = [
    { key: 'workout', label: t('tabs.workout'), Glyph: Barbell, onPress: startWorkout },
    { key: 'metrics', label: t('menu.metrics'), Glyph: Scales, onPress: go('/metrics') },
    { key: 'food', label: t('menu.food'), Glyph: ForkKnife, onPress: go('/food') },
  ];

  const scrimOpacity = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.5] });
  const spin = anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });

  return (
    <>
      {/* Full-screen dim; a tap anywhere on it closes with no action. */}
      <Animated.View
        style={[s.scrim, { opacity: scrimOpacity }]}
        pointerEvents={open ? 'auto' : 'none'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityLabel={t('common.cancel')}
        />
      </Animated.View>

      {/* The launcher column: speed-dial items above, the "+" at the bottom, overlapping the bar's
          top edge. box-none so empty space passes touches through to the scrim/bar below. Takes
          the bar's translate so the "+" hides and returns as part of the same unit. */}
      <Animated.View
        style={[
          s.dock,
          { bottom: barBottom + barHeight - BTN / 2, transform: translateY ? [{ translateY }] : [] },
        ]}
        pointerEvents="box-none"
      >
        {actions.map((a, i) => (
          <SpeedDialItem key={a.key} action={a} index={i} anim={anim} open={open} styles={s} accent={colors.accent} />
        ))}

        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={t('tabs.workout')}
          style={s.button}
        >
          <Animated.View style={{ transform: [{ rotate: spin }] }}>
            <Plus size={28} color={colors.bg} weight="bold" />
          </Animated.View>
        </Pressable>
      </Animated.View>
    </>
  );
}

/** One speed-dial action: springs up from behind the button, staggered by its position. */
function SpeedDialItem({
  action,
  index,
  anim,
  open,
  styles: s,
  accent,
}: {
  action: { label: string; Glyph: Icon; onPress: () => void };
  index: number;
  anim: Animated.Value;
  open: boolean;
  styles: ReturnType<typeof useStyles>;
  accent: string;
}) {
  // A short cascade: each item starts a little later than the one before it.
  const start = Math.min(index * 0.18, 0.5);
  const base = { inputRange: [start, 1], extrapolate: 'clamp' as const };
  const opacity = anim.interpolate({ ...base, outputRange: [0, 1] });
  const translateY = anim.interpolate({ ...base, outputRange: [12, 0] });
  const scale = anim.interpolate({ ...base, outputRange: [0.6, 1] });
  const { Glyph } = action;

  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      style={[s.itemWrap, { opacity, transform: [{ translateY }, { scale }] }]}
    >
      <Pressable
        onPress={() => {
          void hapticLight();
          action.onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        style={s.itemCircle}
      >
        <Glyph size={22} color={accent} weight="regular" />
      </Pressable>
    </Animated.View>
  );
}

// Styles are a function of the palette so a light/dark switch repaints them (hard rule).
const useStyles = (colors: ColorPalette) =>
  useMemo(
    () =>
      StyleSheet.create<{
        scrim: ViewStyle;
        dock: ViewStyle;
        button: ViewStyle;
        itemWrap: ViewStyle;
        itemCircle: ViewStyle;
      }>({
        // Black in either theme — a dim, not a surface — so a literal is correct here.
        scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000' },
        dock: { position: 'absolute', insetInlineStart: 0, insetInlineEnd: 0, alignItems: 'center', gap: 14 },
        button: {
          width: BTN,
          height: BTN,
          borderRadius: radius.pill,
          backgroundColor: colors.accent,
          alignItems: 'center',
          justifyContent: 'center',
          ...shadow(colors.shadow).floating,
        },
        itemWrap: { borderRadius: radius.pill },
        itemCircle: {
          width: 48,
          height: 48,
          borderRadius: radius.pill,
          backgroundColor: colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1,
          borderColor: colors.glassEdge,
          ...shadow(colors.shadow).card,
        },
      }),
    [colors],
  );
