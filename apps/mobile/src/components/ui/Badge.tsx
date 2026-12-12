import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, radius, spacing } from '@/theme';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export type BadgeProps = {
  label: string;
  tone: BadgeTone;
};

const TONE_COLORS: Record<BadgeTone, string> = {
  neutral: colors.muted,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
};

export function Badge({ label, tone }: BadgeProps) {
  const fg = TONE_COLORS[tone];
  return (
    <View style={[styles.badge, { borderColor: fg }]}>
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: radius,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  label: { fontSize: fontSize.sm, fontWeight: '700' },
});
