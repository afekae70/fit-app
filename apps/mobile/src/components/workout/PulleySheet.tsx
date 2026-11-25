/**
 * Which pulley one exercise occurrence is on: pick one of this exercise's pulleys, none, or add
 * a new one and pick it in the same move (docs/specs/pulley-tracking.md).
 *
 * Its own sheet rather than `ActionSheetProvider.ask`, because adding needs a text field and a
 * difficulty, which a list of choices cannot hold. The Modal markup is the provider's, so the
 * two read as one component. It hangs from the top, like the provider's searchable sheet and for
 * the same reason: a Modal is its own window, which is not resized for the keyboard, so a text
 * field at the bottom of the screen would be typed blind. Each pulley is a row of its own so that managing it (rename,
 * difficulty, archive, best set) can later sit on that row, in this same sheet.
 */

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'phosphor-react-native';

import type { PulleyDifficulty, PulleyRow } from '../../db/pulleys.js';
import { isRtlLanguage, type Language } from '../../i18n/index.js';
import { useTheme } from '../../ThemeProvider.js';
import { fontSize, radius, spacing, type ColorPalette } from '../../theme.js';
import { Glyph } from '../Glyph.js';
import { Pressable } from '../Pressable.js';
import { Text, TextInput } from '../Text.js';
import { Button, Segmented } from '../ui.js';

type DifficultyChoice = PulleyDifficulty | 'none';

export function PulleySheet({
  pulleys,
  selectedId,
  onPick,
  onAdd,
  onClose,
}: {
  pulleys: readonly PulleyRow[];
  selectedId: string | null;
  /** Null puts the occurrence back on no pulley. */
  onPick: (pulleyId: string | null) => void;
  /** The name arrives trimmed and never blank. */
  onAdd: (pulley: { name: string; difficulty: PulleyDifficulty | null }) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  // A Modal renders outside the app's direction wrapper; see ActionSheetProvider.
  const direction = isRtlLanguage(i18n.language as Language) ? 'rtl' : 'ltr';
  const insets = useSafeAreaInsets();
  const windowHeight = useWindowDimensions().height;
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  const [name, setName] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyChoice>('none');

  const difficultyLabel = (value: PulleyDifficulty) =>
    value === 'easy' ? t('pulley.easy') : value === 'medium' ? t('pulley.medium') : t('pulley.hard');

  const trimmed = name.trim();

  const row = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [s.row, selected && s.rowSelected, pressed && s.pressed]}
    >
      <Text style={[s.rowLabel, selected && s.rowLabelSelected]}>{label}</Text>
      {selected ? <Glyph icon={Check} style={s.rowLabelSelected} /> : null}
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessible={false}>
        <Pressable
          style={[s.sheet, { direction, paddingTop: insets.top + spacing.md }]}
          onPress={() => undefined}
          accessible={false}
        >
          <Text style={s.title}>{t('pulley.title')}</Text>
          <Text style={s.message}>{t('pulley.hint')}</Text>

          <ScrollView
            // Capped to the top half, so the field and the add button stay above the keys.
            style={{ maxHeight: windowHeight * 0.5 }}
            contentContainerStyle={s.list}
            bounces={false}
            keyboardShouldPersistTaps="handled"
          >
            {pulleys.map((pulley) =>
              row(
                pulley.id,
                pulley.difficulty
                  ? `${pulley.name} · ${difficultyLabel(pulley.difficulty)}`
                  : pulley.name,
                pulley.id === selectedId,
                () => onPick(pulley.id),
              ),
            )}
            {row('none', t('pulley.none'), selectedId === null, () => onPick(null))}

            <Text style={s.section}>{t('pulley.addTitle')}</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={t('pulley.namePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={s.input}
              returnKeyType="done"
              // Not autoFocus: inside a Modal it focuses without raising the keyboard
              // (see ActionSheetProvider).
              accessibilityLabel={t('pulley.addTitle')}
            />
            <Segmented<DifficultyChoice>
              label={t('pulley.difficulty')}
              options={[
                { value: 'none', label: t('pulley.noDifficulty') },
                { value: 'easy', label: t('pulley.easy') },
                { value: 'medium', label: t('pulley.medium') },
                { value: 'hard', label: t('pulley.hard') },
              ]}
              selected={difficulty}
              onSelect={setDifficulty}
            />
            <Button
              label={t('pulley.add')}
              disabled={trimmed === ''}
              onPress={() =>
                onAdd({ name: trimmed, difficulty: difficulty === 'none' ? null : difficulty })
              }
            />
          </ScrollView>

          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [s.cancel, pressed && s.pressed]}
          >
            <Text style={s.cancelLabel}>{t('common.cancel')}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const createStyles = (colors: ColorPalette) =>
  StyleSheet.create<{
    backdrop: ViewStyle;
    sheet: ViewStyle;
    title: TextStyle;
    message: TextStyle;
    list: ViewStyle;
    row: ViewStyle;
    rowSelected: ViewStyle;
    rowLabel: TextStyle;
    rowLabelSelected: TextStyle;
    section: TextStyle;
    input: TextStyle;
    pressed: ViewStyle;
    cancel: ViewStyle;
    cancelLabel: TextStyle;
  }>({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-start' },
    sheet: {
      backgroundColor: colors.surface,
      borderBottomStartRadius: radius.xl,
      borderBottomEndRadius: radius.xl,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '700', textAlign: 'auto' },
    message: { color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 20, textAlign: 'auto' },
    list: { gap: spacing.sm },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      minHeight: 52,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: 'transparent',
      backgroundColor: colors.surfaceRaised,
    },
    rowSelected: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
    rowLabel: {
      flexShrink: 1,
      color: colors.text,
      fontSize: fontSize.md,
      fontWeight: '600',
      textAlign: 'auto',
    },
    rowLabelSelected: { color: colors.accent },
    section: {
      color: colors.textSecondary,
      fontSize: fontSize.sm,
      fontWeight: '700',
      textAlign: 'auto',
      marginTop: spacing.md,
    },
    input: {
      color: colors.text,
      fontSize: fontSize.md,
      backgroundColor: colors.surfaceRaised,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      textAlign: 'auto',
    },
    pressed: { opacity: 0.7 },
    cancel: { borderRadius: radius.md, minHeight: 52, justifyContent: 'center' },
    cancelLabel: {
      color: colors.textMuted,
      fontSize: fontSize.md,
      fontWeight: '600',
      textAlign: 'center',
    },
  });
