import { Pressable, StyleSheet, Text } from 'react-native';
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, fontSize, spacing } from '@/theme';

export type FabProps = {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label?: string;
  onPress: () => void;
};

export function Fab({ icon, label, onPress }: FabProps) {
  const handlePress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? icon}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.fab,
        label ? styles.withLabel : styles.iconOnly,
        pressed && styles.pressed,
      ]}
    >
      <MaterialCommunityIcons name={icon} size={26} color={colors.primaryText} accessibilityLabel={label ?? icon} />
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    elevation: 4,
  },
  iconOnly: { width: 64 },
  withLabel: { paddingHorizontal: spacing.lg },
  pressed: { opacity: 0.85 },
  label: { fontSize: fontSize.lg, fontWeight: '700', color: colors.primaryText },
});
