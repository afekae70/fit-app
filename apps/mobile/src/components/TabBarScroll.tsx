/**
 * The one signal that carries scroll from whichever tab screen is on top to the bottom bar.
 *
 * Mounted once around the tab navigator (see `(tabs)/_layout.tsx`). Each scrolling tab screen
 * hands its `onScroll` to this provider; the provider runs the pure `barVisibility` rule and
 * drives a single 0→1 value — 0 shown, 1 hidden. The bar reads that value and translates itself,
 * and the center button, off the bottom of the screen as one unit.
 *
 * It is only a feeder: it never claims the touch, so it sits alongside the swipe-between-tabs
 * `PanResponder` and each screen's `RefreshControl` without any of the three cancelling another.
 *
 * `hidden` moves on the native driver, as a transform does, so the translate it feeds never
 * shares a node with a colour or layout value (the project's mixed-driver crash). Reduced motion
 * snaps it rather than springing.
 */

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';
import { Animated, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { BAR_RETURN_AFTER_MS, barShownAfterScroll } from './barVisibility.js';
import { useReduceMotion } from './motion.js';

interface TabBarScrollValue {
  /** 0 when the bar is shown, 1 when it is hidden; the bar interpolates it to its own travel. */
  hidden: Animated.Value;
  /** Fed by each scrolling tab screen's `ScrollView` `onScroll`. */
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

const noop = () => {};
const TabBarScrollContext = createContext<TabBarScrollValue | null>(null);

export function TabBarScrollProvider({ children }: { children: ReactNode }) {
  const reduceMotion = useReduceMotion();
  const hidden = useRef(new Animated.Value(0)).current;
  const shown = useRef(true);
  const lastY = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const animateTo = useCallback(
    (next: boolean) => {
      if (next === shown.current) return;
      shown.current = next;
      const toValue = next ? 0 : 1;
      if (reduceMotion) hidden.setValue(toValue);
      else Animated.spring(hidden, { toValue, useNativeDriver: true, friction: 9, tension: 90 }).start();
    },
    [hidden, reduceMotion],
  );

  useEffect(() => () => {
    if (idle.current) clearTimeout(idle.current);
  }, []);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const y = contentOffset.y;
      const next = barShownAfterScroll({
        delta: y - lastY.current,
        offsetY: y,
        shown: shown.current,
        // A pixel of slack so a list the exact height of its viewport is not called scrollable.
        scrollable: contentSize.height > layoutMeasurement.height + 1,
      });
      lastY.current = y;
      animateTo(next);
      // Every event pushes the return back; the last one of a scroll lets it happen. A momentum
      // fling keeps sending events until it settles, so the bar waits for the page to stop.
      if (idle.current) clearTimeout(idle.current);
      if (!next) idle.current = setTimeout(() => animateTo(true), BAR_RETURN_AFTER_MS);
    },
    [animateTo],
  );

  return (
    <TabBarScrollContext.Provider value={{ hidden, onScroll }}>
      {children}
    </TabBarScrollContext.Provider>
  );
}

/** The bar reads `hidden`; a tab screen takes `onScroll`. Safe to call outside the provider. */
export function useTabBarScroll(): TabBarScrollValue {
  return useContext(TabBarScrollContext) ?? { hidden: FALLBACK, onScroll: noop };
}

// A screen rendered without the provider (a test, a pushed route) still has something to read.
const FALLBACK = new Animated.Value(0);
