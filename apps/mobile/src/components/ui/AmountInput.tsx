import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { parseRupeesInput } from '@khata/core';
import { useT } from '@/i18n';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export type AmountInputProps = {
  label: string;
  valuePaise: number | null;
  onChangePaise: (p: number | null) => void;
  error?: string | null;
  autoFocus?: boolean;
};

function paiseToInputText(paise: number | null): string {
  if (paise === null) return '';
  if (paise % 100 === 0) return String(paise / 100);
  return (paise / 100).toFixed(2).replace(/0$/, '');
}

export function AmountInput({
  label,
  valuePaise,
  onChangePaise,
  error,
  autoFocus = false,
}: AmountInputProps) {
  const t = useT();
  const [text, setText] = useState(() => paiseToInputText(valuePaise));
  const lastEmittedRef = useRef<number | null>(valuePaise);

  useEffect(() => {
    if (lastEmittedRef.current === valuePaise) return;
    lastEmittedRef.current = valuePaise;
    setText(paiseToInputText(valuePaise));
  }, [valuePaise]);

  const handleChange = (next: string) => {
    setText(next);
    const parsed = next.trim().length === 0 ? null : parseRupeesInput(next);
    lastEmittedRef.current = parsed;
    onChangePaise(parsed);
  };

  const invalid = text.trim().length > 0 && parseRupeesInput(text) === null;
  const shownError = error ?? (invalid ? t('ui.invalidAmount', 'Enter a valid amount') : null);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, shownError ? styles.boxError : null]}>
        <Text style={styles.prefix}>₹</Text>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={handleChange}
          placeholder="0"
          placeholderTextColor={colors.muted}
          keyboardType="decimal-pad"
          autoFocus={autoFocus}
          accessibilityLabel={label}
        />
      </View>
      {shownError ? <Text style={styles.error}>{shownError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  box: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
  },
  boxError: { borderColor: colors.danger },
  prefix: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  input: {
    flex: 1,
    minHeight: minTouch - 2,
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.text,
  },
  error: { fontSize: fontSize.sm, color: colors.danger },
});
