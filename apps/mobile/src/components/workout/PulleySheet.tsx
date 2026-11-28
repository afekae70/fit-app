/**
 * Which pulley one exercise occurrence is on: pick one of this exercise's pulleys, none, or add
 * a new one and pick it in the same move (docs/specs/pulley-tracking.md).
 *
 * Its own sheet rather than `ActionSheetProvider.ask`, because adding needs a text field and a
 * difficulty, which a list of choices cannot hold. The Modal markup is the provider's, so the
 * two read as one component. It hangs from the top, like the provider's searchable sheet and for
 * the same reason: a Modal is its own window, which is not resized for the keyboard, so a text
 * field at the bottom of the screen would be typed blind. Each pulley is a row of its own, and
 * managing it (rename, difficulty, archive) opens under that row. Each row also shows the best
 * set logged on that pulley, so an easy pulley can be read against a hard one — as it was
 * lifted, never converted.
 */

import type { PulleyGroup } from '../../workout/pulleyGroups.js';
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
import { Check, PencilSimple } from 'phosphor-react-native';

import type { PulleyBest, PulleyDifficulty, PulleyRow } from '../../db/pulleys.js';
import { isRtlLanguage, type Language } from '../../i18n/index.js';
import { useTheme } from '../../ThemeProvider.js';
import { fontSize, radius, spacing, type ColorPalette } from '../../theme.js';
import { kgToDisplay, weightUnitKey } from '../../units.js';
import { useUnit } from '../../UnitsProvider.js';
import { Glyph } from '../Glyph.js';
import { Pressable } from '../Pressable.js';
import { Text, TextInput } from '../Text.js';
import { Button, Segmented } from '../ui.js';

type DifficultyChoice = PulleyDifficulty | 'none';

/** Each choice's label, in the order the choices are offered. */
const DIFFICULTY_LABEL_KEYS = {
  none: 'pulley.noDifficulty',
  easy: 'pulley.easy',
  medium: 'pulley.medium',
  hard: 'pulley.hard',
} as const satisfies Record<DifficultyChoice, string>;

export function PulleySheet({
  pulleys,
  bests,
  selectedId,
  onPick,
  onAdd,
  onRename,
  onSetDifficulty,
  onArchive,
  onClose,
  group = null,
}: {
  pulleys: readonly PulleyRow[];
  /** The pool the list is shared across, said under the title so a shared pulley is no surprise. */
  group?: PulleyGroup | null;
  /** Best working set per pulley id; a pulley with nothing logged has no entry. */
  bests: Readonly<Record<string, PulleyBest>>;
  selectedId: string | null;
  /** Null puts the occurrence back on no pulley. */
  onPick: (pulleyId: string | null) => void;
  /** The name arrives trimmed and never blank. */
  onAdd: (pulley: { name: string; difficulty: PulleyDifficulty | null }) => void;
  /** The name arrives trimmed and never blank. */
  onRename: (pulleyId: string, name: string) => void;
  onSetDifficulty: (pulleyId: string, difficulty: PulleyDifficulty | null) => void;
  onArchive: (pulley: PulleyRow) => void;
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
  /** The pulley whose management panel is open, and the name being typed for it. */
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const unit = useUnit();

  const difficultyLabel = (value: DifficultyChoice) => t(DIFFICULTY_LABEL_KEYS[value]);

  const trimmed = name.trim();
  const editTrimmed = editName.trim();

  const difficultyOptions = (Object.keys(DIFFICULTY_LABEL_KEYS) as DifficultyChoice[]).map(
    (value) => ({ value, label: difficultyLabel(value) }),
  );

  const bestLabel = (pulleyId: string) => {
    const best = bests[pulleyId];
    return best
      ? t('pulley.best', {
          value: `${kgToDisplay(best.weight_kg, unit)} ${t(`common.${weightUnitKey(unit)}`)} × ${best.reps}`,
        })
      : t('pulley.noBest');
  };

  const pulleyRow = (pulley: PulleyRow) => {
    const selected = pulley.id === selectedId;
    const editing = pulley.id === editingId;
    return (
      <View key={pulley.id} style={s.pulley}>
        <View style={s.pulleyLine}>
          <Pressable
            onPress={() => onPick(pulley.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={({ pressed }) => [
              s.row,
              s.pulleyPick,
              selected && s.rowSelected,
              pressed && s.pressed,
            ]}
          >
            <View style={s.pulleyText}>
              <Text style={[s.rowLabel, selected && s.rowLabelSelected]}>
                {pulley.difficulty
                  ? `${pulley.name} · ${difficultyLabel(pulley.difficulty)}`
                  : pulley.name}
              </Text>
              <Text style={s.best}>{bestLabel(pulley.id)}</Text>
            </View>
            {selected ? <Glyph icon={Check} style={s.rowLabelSelected} /> : null}
          </Pressable>
          <Pressable
            onPress={() => {
              setEditingId(editing ? null : pulley.id);
              setEditName(pulley.name);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: editing }}
            accessibilityLabel={t('pulley.manage', { name: pulley.name })}
            style={({ pressed }) => [
              s.row,
              s.editButton,
              editing && s.rowSelected,
              pressed && s.pressed,
            ]}
          >
            <Glyph icon={PencilSimple} style={[s.rowLabel, editing && s.rowLabelSelected]} />
          </Pressable>
        </View>
        {editing ? (
          <View style={s.manage}>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder={t('pulley.namePlaceholder')}
              placeholderTextColor={colors.textMuted}
              style={s.input}
              returnKeyType="done"
              accessibilityLabel={t('pulley.rename')}
            />
            <Button
              label={t('pulley.rename')}
              variant="secondary"
              disabled={editTrimmed === '' || editTrimmed === pulley.name}
              onPress={() => onRename(pulley.id, editTrimmed)}
            />
            <Segmented<DifficultyChoice>
              label={t('pulley.difficulty')}
              options={difficultyOptions}
              selected={pulley.difficulty ?? 'none'}
              onSelect={(value) => onSetDifficulty(pulley.id, value === 'none' ? null : value)}
            />
            <Button
              label={t('pulley.archive')}
              variant="danger"
              onPress={() => onArchive(pulley)}
            />
          </View>
        ) : null}
      </View>
    );
  };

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
          {group ? <Text style={s.message}>{t(`pulley.shared_${group}`)}</Text> : null}

          <ScrollView
            // Capped to the top half, so the field and the add button stay above the keys.
            style={{ maxHeight: windowHeight * 0.5 }}
            contentContainerStyle={s.list}
            bounces={false}
            keyboardShouldPersistTaps="handled"
          >
            {pulleys.map(pulleyRow)}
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
              options={difficultyOptions}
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
    pulley: ViewStyle;
    pulleyLine: ViewStyle;
    pulleyPick: ViewStyle;
    pulleyText: ViewStyle;
    best: TextStyle;
    editButton: ViewStyle;
    manage: ViewStyle;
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
    pulley: { gap: spacing.sm },
    pulleyLine: { flexDirection: 'row', gap: spacing.sm },
    pulleyPick: { flex: 1, paddingVertical: spacing.sm },
    pulleyText: { flexShrink: 1, gap: 2 },
    best: { color: colors.textMuted, fontSize: fontSize.sm, textAlign: 'auto' },
    editButton: { width: 52, paddingHorizontal: 0, justifyContent: 'center' },
    manage: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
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
