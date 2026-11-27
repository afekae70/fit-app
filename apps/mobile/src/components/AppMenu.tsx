/**
 * The way to everything that is not a tab.
 *
 * Before this, the screens outside the tab bar were reached by knowing where they were hidden:
 * the coach and the nutrition screen only through the profile, and the profile only through the
 * initials bubble on the home screen. Three taps deep, on a control that looked like decoration,
 * and invisible from any other page. Two of those screens are among the most expensive things in
 * the app and were the hardest to find.
 *
 * So: one button, the same place on every screen that has a header, opening the same list. The
 * tab bar keeps the four things done while training; this holds everything done occasionally.
 *
 * It opens the reveal menu (RevealMenu.tsx): the app steps aside and the list is underneath. It
 * used to be an action sheet; the list itself, and why there is still no drawer library, live there.
 */

import { List } from 'phosphor-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable.js';

import { useTheme } from '../ThemeProvider.js';
import { radius } from '../theme.js';
import { useRevealMenu } from './RevealMenu.js';

export function MenuButton({ pushToEnd = false }: { pushToEnd?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { open } = useRevealMenu();

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={t('menu.open')}
      hitSlop={8}
      style={({ pressed }) => [
        styles.button,
        pushToEnd && styles.pushToEnd,
        pressed && styles.pressed,
      ]}
    >
      <List size={22} color={colors.text} weight="regular" />
    </Pressable>
  );
}

/* Nothing here is tinted — the icon takes its colour from the theme at the call site — so these
   can be built once rather than per palette. */
const styles = StyleSheet.create<{ button: ViewStyle; pushToEnd: ViewStyle; pressed: ViewStyle }>({
  button: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Sends itself to the end of whatever row it is dropped into, so a header does not have to be
  // rebuilt around it. `marginStart` is logical, so it mirrors with the layout.
  pushToEnd: { marginStart: 'auto' },
  pressed: { opacity: 0.6 },
});
