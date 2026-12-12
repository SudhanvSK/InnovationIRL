import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/theme';

export type AvatarProps = {
  name: string;
  size?: number;
};

const AVATAR_PALETTE = [
  colors.primary,
  colors.info,
  colors.success,
  colors.warning,
  colors.danger,
  '#6D28D9',
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function pickColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function Avatar({ name, size = 44 }: AvatarProps) {
  const initials = getInitials(name);
  const bg = pickColor(name);
  return (
    <View
      accessibilityLabel={name}
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
        },
      ]}
    >
      <Text style={[styles.text, { fontSize: Math.round(size * 0.4) }]}>{initials}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  text: { color: colors.primaryText, fontWeight: '700' },
});
