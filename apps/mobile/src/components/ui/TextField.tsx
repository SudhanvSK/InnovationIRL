import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (s: string) => void;
  placeholder?: string;
  error?: string | null;
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad' | 'phone-pad';
  autoFocus?: boolean;
  maxLength?: number;
  multiline?: boolean;
  secureTextEntry?: boolean;
};

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  keyboardType = 'default',
  autoFocus = false,
  maxLength,
  multiline = false,
  secureTextEntry = false,
}: TextFieldProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[
          styles.input,
          multiline && styles.multiline,
          error ? styles.inputError : null,
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={keyboardType}
        autoFocus={autoFocus}
        maxLength={maxLength}
        multiline={multiline}
        secureTextEntry={secureTextEntry}
        accessibilityLabel={label}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  input: {
    minHeight: minTouch,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.md,
    color: colors.text,
  },
  multiline: { minHeight: minTouch * 1.8, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
  error: { fontSize: fontSize.sm, color: colors.danger },
});
