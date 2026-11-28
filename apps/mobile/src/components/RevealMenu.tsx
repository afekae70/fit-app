/**
 * The app menu as a reveal: the whole app shrinks into a rounded card and slides aside, and the
 * menu is underneath it, already there (the owner, 2026-11-27, style 3 of a reel of side menus).
 *
 * ## Why the whole app moves
 *
 * A reveal is the page stepping out of the way, not a panel sliding over it, so this wraps
 * everything the root layout draws — the background, the brand bar, every screen and the tab bar —
 * and the menu is painted behind it. The card left on the far side stays in view and closes the
 * menu when tapped, as does the system back button.
 *
 * ## Still no drawer library
 *
 * The reason the menu was an action sheet before still holds: a drawer brings a navigation library
 * whose edge-swipe competes with the workout screen's horizontal swipe. This opens only from the
 * menu button, so there is no gesture to compete with.
 *
 * ## Drivers
 *
 * One value, 0 closed to 1 open, native-driven, only ever as transform or opacity. The card's
 * rounded corners are not animated — a radius cannot ride the native driver, and must never share
 * a node with a value that does — they are switched on while the card is away from full screen.
 */

import { router, usePathname, type Href } from 'expo-router';
import {
  ChalkboardTeacher,
  ForkKnife,
  GearSix,
  House,
  Notebook,
  Scales,
  SignOut,
  Sparkle,
  UserCircle,
  type Icon,
} from 'phosphor-react-native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  BackHandler,
  Image,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LOCAL_USER_ID } from '../auth/AppGate.js';
import { useAuth } from '../auth/AuthProvider.js';
import { useSignOut } from '../auth/useSignOut.js';
import { useAvatar } from '../profile/useAvatar.js';
import { hapticLight } from '../haptics.js';
import { isRtlLanguage, type Language } from '../i18n/index.js';
import { useTheme } from '../ThemeProvider.js';
import { radius, type ColorPalette } from '../theme.js';
import { useReduceMotion } from './motion.js';
import { Pressable } from './Pressable.js';
import { Text } from './Text.js';

/**
 * Everything reachable from the menu, in the order it is offered: home first, then by how close
 * each one is to training — the profile and the coaches shape the plan, food and measurements are
 * recorded alongside it, settings are maintenance. The screen that is open is marked, not hidden:
 * in a list that stays on screen, where you are is part of what it says.
 */
const DESTINATIONS: readonly { route: Href; label: string; Glyph: Icon }[] = [
  { route: '/', label: 'menu.home', Glyph: House },
  { route: '/profile', label: 'menu.profile', Glyph: UserCircle },
  { route: '/coach', label: 'menu.coach', Glyph: Sparkle },
  { route: '/coaching', label: 'menu.coaching', Glyph: ChalkboardTeacher },
  { route: '/nutrition', label: 'menu.nutrition', Glyph: ForkKnife },
  { route: '/food', label: 'menu.food', Glyph: Notebook },
  { route: '/metrics', label: 'menu.metrics', Glyph: Scales },
  { route: '/settings', label: 'menu.settings', Glyph: GearSix },
];

/** How much of the screen's width the card travels, and how small it gets. */
const TRAVEL = 0.62;
const SCALE = 0.84;
const CARD_RADIUS = 28;

interface RevealMenuValue {
  open: () => void;
  close: () => void;
}

const RevealMenuContext = createContext<RevealMenuValue | null>(null);

/** The menu button's way in. Outside the provider (a test) it does nothing. */
export function useRevealMenu(): RevealMenuValue {
  return useContext(RevealMenuContext) ?? NOOP;
}
const NOOP: RevealMenuValue = { open: () => {}, close: () => {} };

export function RevealMenu({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const s = useMemo(() => createStyles(colors), [colors]);
  const rtl = isRtlLanguage(i18n.language as Language);

  const progress = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  /** True from the moment it starts opening until it has finished closing: the card is rounded. */
  const [away, setAway] = useState(false);

  const run = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (next) setAway(true);
      const done = () => {
        if (!next) setAway(false);
      };
      if (reduceMotion) {
        progress.setValue(next ? 1 : 0);
        done();
        return;
      }
      Animated.spring(progress, {
        toValue: next ? 1 : 0,
        useNativeDriver: true,
        friction: 10,
        tension: 70,
      }).start(({ finished }) => finished && done());
    },
    [progress, reduceMotion],
  );

  const value = useMemo<RevealMenuValue>(
    () => ({
      open: () => {
        void hapticLight();
        run(true);
      },
      close: () => run(false),
    }),
    [run],
  );

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      run(false);
      return true;
    });
    return () => sub.remove();
  }, [open, run]);

  // Toward the end side: in Hebrew the menu is on the right and the card moves left.
  const direction = rtl ? -1 : 1;
  const cardStyle = {
    transform: [
      {
        translateX: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, direction * width * TRAVEL],
        }),
      },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, SCALE] }) },
    ],
  };

  return (
    <RevealMenuContext.Provider value={value}>
      <View style={s.root}>
        <MenuPanel
          progress={progress}
          open={open}
          direction={direction}
          onClose={() => run(false)}
          styles={s}
        />
        <Animated.View
          style={[s.card, away && s.cardAway, cardStyle]}
          // Hidden from the screen reader while the menu is the thing on screen.
          importantForAccessibility={open ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={open}
        >
          <View style={[s.cardClip, away && s.cardClipAway]}>{children}</View>
          {open ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => run(false)}
              accessibilityRole="button"
              accessibilityLabel={i18n.t('menu.close')}
            />
          ) : null}
        </Animated.View>
      </View>
    </RevealMenuContext.Provider>
  );
}

function MenuPanel({
  progress,
  open,
  direction,
  onClose,
  styles: s,
}: {
  progress: Animated.Value;
  open: boolean;
  direction: number;
  onClose: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const { session, isConfigured } = useAuth();
  const signOut = useSignOut();
  // The menu sits above the gate that provides the current user, so it works the id out the same
  // way the gate does: the signed-in account, or the one local profile before sign-in exists.
  const userId = isConfigured && session ? session.user.id : LOCAL_USER_ID;
  const avatarUri = useAvatar(userId);

  const email = session?.user.email ?? '';
  const name = email.split('@')[0] ?? '';
  const initials = name.slice(0, 2).toUpperCase();

  const go = (route: Href) => {
    onClose();
    if (route === pathname) return;
    // The tabs are navigated to, not pushed: pushing home would stack it over where you were.
    if (route === '/') router.navigate(route);
    else router.push(route);
  };

  const panelStyle = {
    opacity: progress,
    transform: [
      {
        translateX: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [-direction * 28, 0],
        }),
      },
    ],
  };

  return (
    <Animated.View
      style={[s.panel, { width: width * TRAVEL - 8, paddingTop: insets.top + 28, paddingBottom: insets.bottom + 20 }, panelStyle]}
      pointerEvents={open ? 'auto' : 'none'}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!open}
    >
      <View style={s.person}>
        {/* The profile picture when one was chosen, the initials otherwise — as on the home screen. */}
        <View style={s.avatar}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={s.avatarImage} accessibilityIgnoresInvertColors />
          ) : (
            <Text style={s.avatarText}>{initials || '·'}</Text>
          )}
        </View>
        {name ? (
          <Text style={s.name} numberOfLines={1}>
            {name}
          </Text>
        ) : null}
        {email ? (
          <Text style={s.email} numberOfLines={1}>
            {email}
          </Text>
        ) : null}
      </View>

      <ScrollView style={s.list} contentContainerStyle={s.listContent} showsVerticalScrollIndicator={false}>
        {DESTINATIONS.map(({ route, label, Glyph }) => {
          const current = route === pathname;
          return (
            <Pressable
              key={label}
              onPress={() => go(route)}
              accessibilityRole="button"
              accessibilityState={{ selected: current }}
              style={({ pressed }) => [s.item, current && s.itemCurrent, pressed && s.pressed]}
            >
              <Glyph size={20} color={current ? colors.accent : colors.textSecondary} weight={current ? 'fill' : 'regular'} />
              <Text style={[s.itemText, current && s.itemTextCurrent]} numberOfLines={1}>
                {t(label)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {session ? (
        <Pressable
          onPress={() => {
            onClose();
            signOut();
          }}
          accessibilityRole="button"
          style={({ pressed }) => [s.item, pressed && s.pressed]}
        >
          <SignOut size={20} color={colors.danger} />
          <Text style={[s.itemText, { color: colors.danger }]}>{t('auth.signOut')}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    root: ViewStyle;
    panel: ViewStyle;
    person: ViewStyle;
    avatar: ViewStyle;
    avatarText: TextStyle;
    avatarImage: ImageStyle;
    name: TextStyle;
    email: TextStyle;
    list: ViewStyle;
    listContent: ViewStyle;
    item: ViewStyle;
    itemCurrent: ViewStyle;
    itemText: TextStyle;
    itemTextCurrent: TextStyle;
    pressed: ViewStyle;
    card: ViewStyle;
    cardAway: ViewStyle;
    cardClip: ViewStyle;
    cardClipAway: ViewStyle;
  }>({
    root: { flex: 1, backgroundColor: colors.bg },
    panel: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      start: 0,
      paddingHorizontal: 20,
      gap: 18,
    },
    person: { gap: 4, alignItems: 'flex-start' },
    avatar: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accentBorder,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 6,
      overflow: 'hidden',
    },
    avatarText: { color: colors.accentLift, fontSize: 18, fontWeight: '700' },
    avatarImage: { width: '100%', height: '100%' },
    name: { color: colors.text, fontSize: 18, fontWeight: '700', textAlign: 'auto' },
    email: { color: colors.textMuted, fontSize: 12, textAlign: 'auto' },
    list: { flex: 1 },
    listContent: { gap: 4 },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: radius.lg,
    },
    itemCurrent: { backgroundColor: colors.accentSoft },
    itemText: { color: colors.text, fontSize: 16, textAlign: 'auto', flexShrink: 1 },
    itemTextCurrent: { color: colors.accent, fontWeight: '700' },
    pressed: { opacity: 0.6 },
    card: { flex: 1 },
    // A shadow under the card while it is away, so it reads as a page lifted off the menu.
    cardAway: {
      shadowColor: colors.shadow,
      shadowOpacity: 0.35,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 12 },
      elevation: 16,
      borderRadius: CARD_RADIUS,
      backgroundColor: colors.bg,
    },
    cardClip: { flex: 1 },
    cardClipAway: { borderRadius: CARD_RADIUS, overflow: 'hidden' },
  });
