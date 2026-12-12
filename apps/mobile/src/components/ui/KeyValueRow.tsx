import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fontSize, spacing } from '@/theme';

export type KeyValueRowProps = {
  label: string;
  value: ReactNode;
};

export function KeyValueRow({ label, value }: KeyValueRowProps) {
  const isPrimitive = typeof value === 'string' || typeof value === 'number';
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.valueWrap}>
        {isPrimitive ? <Text style={styles.valueText}>{value}</Text> : value}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  label: { fontSize: fontSize.md, color: colors.muted, flexShrink: 1 },
  valueWrap: { alignItems: 'flex-end', flexShrink: 1 },
  valueText: { fontSize: fontSize.md, fontWeight: '600', color: colors.text, textAlign: 'right' },
});
