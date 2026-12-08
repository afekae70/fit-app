/**
 * Where a shared workout lands: `justfittraining.com/shared-day?d=…`, or `fitapp://shared-day?d=…`.
 *
 * Shown, never applied: the workout is laid out in full, and only the save button writes it —
 * as a new workout at the end of one of the recipient's plans. See `src/plans/sharedDay.ts`.
 */

import { EXERCISE_BY_KEY } from '@fit/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCurrentUserId } from '../src/auth/CurrentUserProvider.js';
import { useActionSheet } from '../src/components/ActionSheetProvider.js';
import { BrandButton } from '../src/components/BrandButton.js';
import { Text } from '../src/components/Text.js';
import { Button, Card, Hint, ScreenHeader } from '../src/components/ui.js';
import { createPlan, listPlans } from '../src/db/plans.js';
import { getExecutor, newId } from '../src/db/provider.js';
import { hapticSuccess } from '../src/haptics.js';
import { decodeSharedDay, saveSharedDay, sharedDayAppUrl } from '../src/plans/sharedDay.js';
import { useTheme } from '../src/ThemeProvider.js';
import { fontSize, fontWeight, spacing, type ColorPalette } from '../src/theme.js';

/** An Android phone looking at the website, which may well have the app installed. */
const onAndroidWeb =
  Platform.OS === 'web' && typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

/** `4 × 6-8`, `4 × 8`, `4`, or nothing when the workout sets no target. */
function targetLabel(sets: number | null, min: number | null, max: number | null): string {
  const reps =
    min !== null && max !== null && min !== max ? `${min}-${max}` : `${min ?? max ?? ''}`;
  if (sets === null) return reps;
  return reps ? `${sets} × ${reps}` : `${sets}`;
}

export default function SharedDayScreen() {
  const { d } = useLocalSearchParams<{ d?: string }>();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const userId = useCurrentUserId();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { ask, notify } = useActionSheet();
  const day = useMemo(() => decodeSharedDay(d), [d]);
  const [saving, setSaving] = useState(false);
  const isHebrew = i18n.language === 'he';

  const save = () => {
    if (!day || saving) return;
    setSaving(true);
    void (async () => {
      try {
        const db = await getExecutor();
        const plans = await listPlans(db, userId);
        let planId: string;
        if (plans.length === 0) {
          planId = await createPlan(db, userId, newId, t('sharedDay.newGroup'));
        } else if (plans.length === 1) {
          planId = plans[0]!.id;
        } else {
          const picked = await ask({
            title: t('sharedDay.pickGroup'),
            actions: plans.map((plan) => ({ label: plan.name })),
          });
          const plan = picked === null ? undefined : plans[picked];
          if (!plan) {
            setSaving(false);
            return;
          }
          planId = plan.id;
        }
        await saveSharedDay(db, newId, planId, day);
        hapticSuccess();
        router.replace('/plan');
      } catch {
        setSaving(false);
        await notify({ message: t('sharedDay.failed') });
      }
    })();
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xxl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title={t('sharedDay.title')} />
      {day ? (
        <>
          <Hint>{t('sharedDay.hint')}</Hint>
          <Card tone="accent">
            <Text style={styles.name}>{day.name}</Text>
            {day.timing ? (
              <Text style={styles.muted}>
                {t('sharedDay.timed', {
                  work: day.timing.workSeconds,
                  rest: day.timing.restSeconds,
                  count: day.timing.rounds,
                })}
              </Text>
            ) : null}
            <View style={styles.list}>
              {day.exercises.map((exercise, index) => {
                const seed = EXERCISE_BY_KEY.get(exercise.key);
                const name = seed ? (isHebrew ? seed.nameHe : seed.nameEn) : exercise.key;
                const target = targetLabel(exercise.sets, exercise.repsMin, exercise.repsMax);
                return (
                  <View key={index} style={styles.row}>
                    <View style={styles.rowText}>
                      <Text style={styles.exercise}>{name}</Text>
                      {exercise.notes ? <Text style={styles.muted}>{exercise.notes}</Text> : null}
                    </View>
                    {target ? <Text style={styles.target}>{target}</Text> : null}
                  </View>
                );
              })}
            </View>
            <BrandButton label={t('sharedDay.save')} onPress={save} busy={saving} />
          </Card>
          {onAndroidWeb && d ? (
            <Button
              label={t('sharedDay.openInApp')}
              variant="secondary"
              onPress={() => void Linking.openURL(sharedDayAppUrl(d)).catch(() => undefined)}
            />
          ) : null}
        </>
      ) : (
        <Card>
          <Text style={styles.muted}>{t('sharedDay.broken')}</Text>
          <Button
            label={t('sharedDay.toPlan')}
            variant="secondary"
            onPress={() => router.replace('/plan')}
          />
        </Card>
      )}
    </ScrollView>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    screen: ViewStyle;
    content: ViewStyle;
    name: TextStyle;
    muted: TextStyle;
    list: ViewStyle;
    row: ViewStyle;
    rowText: ViewStyle;
    exercise: TextStyle;
    target: TextStyle;
  }>({
    screen: { flex: 1 },
    content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
    name: {
      color: colors.text,
      fontSize: fontSize.lg,
      fontWeight: fontWeight.bold,
      textAlign: 'auto',
    },
    muted: {
      color: colors.textMuted,
      fontSize: fontSize.sm,
      textAlign: 'auto',
      marginTop: spacing.xxs,
    },
    list: { gap: spacing.md, marginVertical: spacing.lg },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    rowText: { flex: 1 },
    exercise: { color: colors.text, fontSize: fontSize.md, textAlign: 'auto' },
    target: {
      color: colors.accent,
      fontSize: fontSize.sm,
      fontWeight: fontWeight.bold,
      fontVariant: ['tabular-nums'],
      // A number range reads left to right in Hebrew too: "4 × 6-8", not "8-6 × 4".
      writingDirection: 'ltr',
    },
  });
