import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { SyncStatus } from '@khata/core';
import { useT } from '@/i18n';
import { colors, fontSize, spacing } from '@/theme';

export type SyncChipProps = {
  status: SyncStatus;
  pendingCount: number;
  onPress?: () => void;
};

type ChipMeta = {
  label: string;
  color: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
};

function getMeta(
  status: SyncStatus,
  pendingCount: number,
  t: ReturnType<typeof useT>,
): ChipMeta {
  switch (status) {
    case 'offline':
      return {
        label: t('sync.chip.offline', 'Offline, {count} pending', { count: pendingCount }),
        color: colors.warning,
        icon: 'cloud-off-outline',
      };
    case 'syncing':
      return {
        label: t('sync.chip.syncing', 'Syncing'),
        color: colors.info,
        icon: 'sync',
      };
    case 'verified':
      return {
        label: t('sync.chip.verified', 'Synced'),
        color: colors.success,
        icon: 'check',
      };
    case 'idle':
      return {
        label: t('sync.chip.idle', 'Online'),
        color: colors.muted,
        icon: 'cloud-check',
      };
    case 'mismatch':
      return {
        label: t('sync.chip.mismatch', 'Check sync'),
        color: colors.danger,
        icon: 'alert',
      };
    case 'error':
      return {
        label: t('sync.chip.error', 'Sync error'),
        color: colors.danger,
        icon: 'alert-circle',
      };
    case 'unregistered':
      return {
        label: t('sync.chip.unregistered', 'Not connected'),
        color: colors.muted,
        icon: 'cloud-off-outline',
      };
  }
}

export function SyncChip({ status, pendingCount, onPress }: SyncChipProps) {
  const t = useT();
  const meta = getMeta(status, pendingCount, t);

  const pill = (
    <View style={[styles.chip, { borderColor: meta.color }]}>
      <MaterialCommunityIcons name={meta.icon} size={16} color={meta.color} accessibilityLabel={meta.label} />
      <Text style={[styles.label, { color: meta.color }]}>{meta.label}</Text>
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={meta.label}
        hitSlop={10}
        onPress={onPress}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        {pill}
      </Pressable>
    );
  }
  return pill;
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  label: { fontSize: fontSize.sm, fontWeight: '700' },
  pressed: { opacity: 0.8 },
});
