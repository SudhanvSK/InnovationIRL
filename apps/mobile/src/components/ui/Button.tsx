// GOLDEN: the only button. Big (56 tall), variants, loading state, light haptic on press.
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
};

const BG = { primary: colors.primary, secondary: colors.card, danger: colors.danger, ghost: 'transparent' } as const;
const FG = { primary: colors.primaryText, secondary: colors.primary, danger: colors.primaryText, ghost: colors.primary } as const;

export function Button({ label, onPress, variant = 'primary', loading = false, disabled = false, icon }: ButtonProps) {
  const inactive = disabled || loading;
  const handlePress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: BG[variant] },
        variant === 'secondary' && styles.outline,
        inactive && styles.inactive,
        pressed && styles.pressed,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={FG[variant]} />
      ) : (
        <View style={styles.row}>
          {icon ? <MaterialCommunityIcons name={icon} size={22} color={FG[variant]} /> : null}
          <Text style={[styles.label, { color: FG[variant] }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: minTouch, borderRadius: radius, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center' },
  outline: { borderWidth: 2, borderColor: colors.primary },
  inactive: { opacity: 0.5 },
  pressed: { opacity: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { fontSize: fontSize.lg, fontWeight: '700' },
});
