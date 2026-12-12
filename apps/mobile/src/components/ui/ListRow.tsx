// GOLDEN: a tappable row for lists. Title, optional subtitle, optional right node, chevron when pressable.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, fontSize, minTouch, spacing } from '@/theme';

export type ListRowProps = {
  title: string;
  subtitle?: string | null;
  right?: ReactNode;
  onPress?: () => void;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  chevron?: boolean;
};

export function ListRow({ title, subtitle, right, onPress, icon, chevron = !!onPress }: ListRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={24} color={colors.primary} style={styles.icon} /> : null}
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
      {chevron ? <MaterialCommunityIcons name="chevron-right" size={24} color={colors.muted} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: minTouch + 8, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.border },
  pressed: { backgroundColor: colors.bg },
  icon: { marginRight: spacing.md },
  texts: { flex: 1 },
  title: { fontSize: fontSize.lg, color: colors.text, fontWeight: '600' },
  subtitle: { fontSize: fontSize.sm, color: colors.muted, marginTop: 2 },
  right: { marginLeft: spacing.sm, alignItems: 'flex-end' },
});
