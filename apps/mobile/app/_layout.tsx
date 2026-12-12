/**
 * Root layout: initialise i18n before the first render, then mount the router.
 *
 * i18n is initialised at module scope rather than in an effect, because `I18nManager.forceRTL`
 * must be applied before any view is laid out — doing it in an effect would mirror the layout
 * one frame late and cause a visible flash on every cold start in Hebrew.
 *
 * `ThemeProvider` sits above everything, including `AuthProvider`/`AppGate` — the sign-in
 * screens need `useTheme()` too, and are exactly where `AnimatedGradientBackground` shows,
 * since they are otherwise the emptiest screens in the app.
 */

import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  type Theme,
} from '@react-navigation/native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppGate } from '../src/auth/AppGate.js';
import { AuthProvider } from '../src/auth/AuthProvider.js';
import { AnimatedGradientBackground } from '../src/components/AnimatedGradientBackground.js';
import { BrandBar } from '../src/components/BrandBar.js';
import { ErrorBoundary } from '../src/components/ErrorBoundary.js';
import { NotificationRouter } from '../src/components/NotificationRouter.js';
import { RevealMenu } from '../src/components/RevealMenu.js';
import { SplashOverlay } from '../src/components/SplashOverlay.js';
import { initI18n, isRtlLanguage, loadStoredLanguage, type Language } from '../src/i18n/index.js';
import { ActionSheetProvider } from '../src/components/ActionSheetProvider.js';
import { ThemeProvider, useTheme } from '../src/ThemeProvider.js';
import { useAppFonts } from '../src/typography/loadFonts.js';

initI18n();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Gyms and military bases have poor signal — the plan calls for offline-first, so
      // cached data stays usable rather than refetching aggressively on a flaky connection.
      staleTime: 60_000,
      retry: 2,
    },
  },
});

function RootLayoutInner() {
  const { scheme } = useTheme();
  const { i18n } = useTranslation();
  const pathname = usePathname();

  // The stored choice, applied once the app is up. Reading it synchronously before the first
  // render is not possible (SecureStore is async), and no longer necessary: the direction
  // wrapper below follows i18next, so a late switch repaints instead of needing a restart.
  useEffect(() => {
    void loadStoredLanguage().then((stored) => {
      if (stored !== i18n.language) void i18n.changeLanguage(stored);
    });
  }, [i18n]);

  /*
   * Layout direction, in place.
   *
   * `I18nManager.forceRTL` only takes effect on the next launch, which is why switching language
   * used to leave the text translated and the layout facing the wrong way until the app was
   * reopened. Yoga's `direction` mirrors this subtree immediately, so every logical property
   * (marginStart, paddingEnd, textAlign: 'auto') resolves against the language actually showing.
   *
   * It does NOT update `I18nManager.isRTL`. Anything reading that flag stays stale until
   * relaunch — see SwipeableRow, which keys its swipe on the language for exactly this reason.
   */
  const direction = isRtlLanguage(i18n.language as Language) ? 'rtl' : 'ltr';

  /*
   * React Navigation's own theme, with a see-through background.
   *
   * On the web every pushed screen (profile, settings, nutrition, metrics, the coach) is wrapped
   * in a container that paints the navigation theme's `background`, and the default theme's is
   * light grey (#F2F2F2). `contentStyle` below only reaches a view inside that container, so the
   * dark cards sat on a grey page. On Android `contentStyle` overrides the same colour, which is
   * why the phone never showed it. Transparent lets AnimatedGradientBackground through, on both.
   */
  const navigationTheme = useMemo<Theme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: 'transparent' } };
  }, [scheme]);

  return (
    <View style={{ flex: 1, direction }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {/* The whole app, background and all, is the card the menu reveals itself from under. */}
      <RevealMenu>
      <AnimatedGradientBackground />
      <AppGate>
        <ErrorBoundary>
          {/* Above the router, so it is fixed: inside a screen it lived in that screen's
              ScrollView and scrolled away with the page. It owns the top safe-area inset for
              everything below it, which is why no screen pads for the notch any more. */}
          <BrandBar />
          {/* Draws nothing: opens what a tapped notification points at, once the app is up. */}
          {/* Not on /auth/*: AppGate lets those through before anyone is signed in, with no
              CurrentUserProvider, and this needs the user (a reset link crashed the screen). */}
          {pathname.startsWith('/auth/') ? null : <NotificationRouter />}
          <View style={{ flex: 1 }}>
            <NavigationThemeProvider value={navigationTheme}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  // Transparent, not a solid fill — AnimatedGradientBackground sits behind the
                  // whole stack, and every screen's own content already paints its own surfaces.
                  contentStyle: { backgroundColor: 'transparent' },
                  // A deliberate fade+rise on every push/pop, the same direction on both
                  // platforms — the native iOS slide and Android fade read as two different
                  // apps side by side.
                  animation: 'fade_from_bottom',
                }}
              >
                <Stack.Screen name="(tabs)" />
                {/* Presented as a sheet so the workout stays visible behind it — picking an
                    exercise is a detour within the session, not a departure from it. */}
                <Stack.Screen name="exercise-picker" options={{ presentation: 'modal' }} />
                {/* The how-to sheet, opened mid-workout: the same reasoning as the picker. */}
                <Stack.Screen name="exercise-guide/[key]" options={{ presentation: 'modal' }} />
              </Stack>
            </NavigationThemeProvider>
          </View>
        </ErrorBoundary>
      </AppGate>
      </RevealMenu>
      {/* Over everything, including the gate: the entrance should play while the app signs in
          and opens the database, not after. It lifts off by itself when it is done. */}
      <SplashOverlay />
    </View>
  );
}

export default function RootLayout() {
  // The typeface, before anything is drawn — a few dozen milliseconds of the launch
  // background, ahead of the splash that covers the rest of start-up. Never for long, and
  // never for good: see `useAppFonts`.
  const fontsReady = useAppFonts();
  if (!fontsReady) return null;

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SafeAreaProvider>
            {/* Inside SafeAreaProvider because the sheet clears the home indicator itself, and
                above the router so any screen can ask a question without mounting its own. */}
            <ActionSheetProvider>
              <RootLayoutInner />
            </ActionSheetProvider>
          </SafeAreaProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
