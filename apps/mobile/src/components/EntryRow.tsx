import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { formatDateTime, formatPaise, type EntryKind, type EntryListItem } from '@khata/core';
import { Badge, MoneyText } from '@/components/ui';
import { useT } from '@/i18n';
import { colors, fontSize, minTouch, spacing } from '@/theme';

export type EntryRowProps = {
  entry: EntryListItem;
  onPress: () => void;
};

const KIND_ICON: Record<EntryKind, keyof typeof MaterialCommunityIcons.glyphMap> = {
  sale: 'cart',
  payment: 'cash',
  adjustment: 'scale-balance',
};

export function EntryRow({ entry, onPress }: EntryRowProps) {
  const t = useT();
  const isVoided = entry.status === 'voided' || entry.status === 'conflict_voided';
  const statusBadge =
    entry.status === 'voided'
      ? { label: t('entry.voidedBadge', 'Voided'), tone: 'danger' as const }
      : entry.status === 'superseded'
        ? { label: t('entry.correctedBadge', 'Corrected'), tone: 'neutral' as const }
        : entry.status === 'conflict_voided' || entry.status === 'conflict_superseded'
          ? { label: t('entry.conflictBadge', 'Conflict'), tone: 'danger' as const }
          : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.summary}, ${formatPaise(entry.amountPaise)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.iconWrap}>
        <MaterialCommunityIcons
          name={KIND_ICON[entry.kind]}
          size={22}
          color={isVoided ? colors.muted : colors.primary}
          accessibilityLabel={entry.kind}
        />
      </View>

      <View style={styles.middle}>
        <Text style={[styles.summary, isVoided && styles.mutedText]} numberOfLines={2}>
          {entry.summary}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {`${formatDateTime(entry.at)} · ${entry.deviceName}`}
        </Text>
      </View>

      <View style={styles.right}>
        {isVoided ? (
          <Text style={styles.strikethrough}>{formatPaise(entry.amountPaise)}</Text>
        ) : (
          <MoneyText paise={entry.amountPaise} size="md" />
        )}
        {statusBadge ? <Badge label={statusBadge.label} tone={statusBadge.tone} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: minTouch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  pressed: { backgroundColor: colors.bg },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  middle: { flex: 1, gap: 2 },
  summary: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  mutedText: { color: colors.muted },
  meta: { fontSize: fontSize.sm, color: colors.muted },
  right: { alignItems: 'flex-end', gap: spacing.xs },
  strikethrough: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.muted,
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
});
