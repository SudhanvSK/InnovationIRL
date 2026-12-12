import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useT } from '@/i18n';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export type SearchBarProps = {
  value: string;
  onChangeText: (s: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
};

export function SearchBar({ value, onChangeText, placeholder, autoFocus = false }: SearchBarProps) {
  const t = useT();
  const label = placeholder ?? t('common.search', 'Search');

  return (
    <View style={styles.box}>
      <MaterialCommunityIcons name="magnify" size={22} color={colors.muted} accessibilityLabel={label} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={colors.muted}
        autoFocus={autoFocus}
        autoCorrect={false}
        accessibilityLabel={label}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('ui.clearSearch', 'Clear search')}
          hitSlop={12}
          onPress={() => onChangeText('')}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons name="close" size={20} color={colors.muted} accessibilityLabel={t('ui.clearSearch', 'Clear search')} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  input: { flex: 1, minHeight: minTouch - 2, fontSize: fontSize.md, color: colors.text },
  clear: { minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
