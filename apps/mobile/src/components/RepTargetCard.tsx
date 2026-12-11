/**
 * "Time to add weight" on the Progress tab: every lift whose last session reached its rep target
 * (`db/repTargets.ts`), with the weight to go to, and the way into setting the targets.
 *
 * Reads its own data on focus, so coming back from the targets screen shows the new verdict.
 */

import { EXERCISE_BY_KEY } from '@fit/shared/catalog';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';

import { useCurrentUserId } from '../auth/CurrentUserProvider.js';
import { getExecutor } from '../db/provider.js';
import { getRepTargets, liftsReadyForWeight, type ReadyLift } from '../db/repTargets.js';
import { hapticLight } from '../haptics.js';
import { useTheme } from '../ThemeProvider.js';
import { fontSize, fontWeight, radius, spacing, type ColorPalette } from '../theme.js';
import { kgToDisplay, weightUnitKey } from '../units.js';
import { useUnit } from '../UnitsProvider.js';
import { Text } from './Text.js';
import { Button, Card, Hint, SectionTitle } from './ui.js';

export function RepTargetCard({ refreshKey }: { refreshKey: number }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const userId = useCurrentUserId();
  const unit = useUnit();
  const isHebrew = i18n.language === 'he';
  const [state, setState] = useState<{ isSet: boolean; ready: ReadyLift[] } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void (async () => {
        const db = await getExecutor();
        const targets = await getRepTargets(db, userId);
        const ready = await liftsReadyForWeight(db, userId, targets);
        const isSet = targets.defaultReps !== null || Object.keys(targets.byExercise).length > 0;
        if (live) setState({ isSet, ready });
      })();
      return () => {
        live = false;
      };
      // refreshKey: pull-to-refresh reads again without leaving the screen.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, refreshKey]),
  );

  if (!state) return null;

  const weight = (kg: number) => `${kgToDisplay(kg, unit)} ${t(`common.${weightUnitKey(unit)}`)}`;
  const nameOf = (key: string) => {
    const seed = EXERCISE_BY_KEY.get(key);
    return seed ? (isHebrew ? seed.nameHe : seed.nameEn) : key;
  };

  let hint = t('repTarget.setupHint');
  if (state.isSet) hint = state.ready.length > 0 ? t('repTarget.readyHint') : t('repTarget.noneReady');

  return (
    <Card style={styles.card}>
      <SectionTitle>{t('repTarget.cardTitle')}</SectionTitle>
      <Hint>{hint}</Hint>
      {state.ready.map((lift) => {
        const values = { from: weight(lift.fromKg), to: weight(lift.toKg), reps: lift.reps };
        return (
          <View
            key={lift.exerciseKey}
            style={styles.row}
            accessible
            accessibilityLabel={t('repTarget.readyA11y', { ...values, exercise: nameOf(lift.exerciseKey) })}
          >
            <Text style={styles.name}>{nameOf(lift.exerciseKey)}</Text>
            <Text style={styles.line}>{t('repTarget.readyLine', values)}</Text>
          </View>
        );
      })}
      <Button
        label={state.isSet ? t('repTarget.edit') : t('repTarget.setup')}
        variant={state.isSet ? 'secondary' : 'primary'}
        onPress={() => {
          hapticLight();
          router.push('/rep-targets');
        }}
      />
    </Card>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{ card: ViewStyle; row: ViewStyle; name: TextStyle; line: TextStyle }>({
    card: { gap: spacing.sm },
    row: {
      gap: spacing.xxs,
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: colors.accentSoft,
    },
    name: { fontSize: fontSize.md, fontWeight: fontWeight.bold, color: colors.text, textAlign: 'auto' },
    line: { fontSize: fontSize.sm, fontWeight: fontWeight.medium, color: colors.accent, textAlign: 'auto' },
  });
