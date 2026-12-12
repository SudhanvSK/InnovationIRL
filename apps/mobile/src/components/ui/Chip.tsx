import { Pressable, StyleSheet, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, fontSize, radius, spacing } from '@/theme';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
};

export function Chip({ label, selected = false, onPress, icon }: ChipProps) {
  const fg = selected ? colors.primaryText : colors.text;
  const iconColor = selected ? colors.primaryText : colors.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={5}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.selected : styles.unselected,
        pressed && styles.pressed,
      ]}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={18} color={iconColor} accessibilityLabel={label} /> : null}
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius,
    borderWidth: 1,
    gap: spacing.xs,
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  unselected: { backgroundColor: colors.card, borderColor: colors.border },
  pressed: { opacity: 0.8 },
  label: { fontSize: fontSize.md, fontWeight: '600' },
});
