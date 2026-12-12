import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export type ErrorBannerTone = 'warning' | 'danger' | 'info';

export type ErrorBannerProps = {
  message: string;
  tone?: ErrorBannerTone;
  onPress?: () => void;
};

const TONE_COLOR: Record<ErrorBannerTone, string> = {
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
};

const TONE_ICON: Record<ErrorBannerTone, keyof typeof MaterialCommunityIcons.glyphMap> = {
  warning: 'alert',
  danger: 'alert-circle',
  info: 'bell-ring',
};

export function ErrorBanner({ message, tone = 'danger', onPress }: ErrorBannerProps) {
  const accent = TONE_COLOR[tone];
  const content = (
    <View style={[styles.banner, { borderColor: accent }]}>
      <MaterialCommunityIcons name={TONE_ICON[tone]} size={22} color={accent} accessibilityLabel={message} />
      <Text style={[styles.message, { color: accent }]}>{message}</Text>
      {onPress ? <MaterialCommunityIcons name="chevron-right" size={22} color={accent} accessibilityLabel={message} /> : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={message}
        onPress={onPress}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  banner: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius,
    borderWidth: 1,
    borderLeftWidth: 4,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  message: { flex: 1, fontSize: fontSize.md, fontWeight: '600' },
  pressed: { opacity: 0.8 },
});
