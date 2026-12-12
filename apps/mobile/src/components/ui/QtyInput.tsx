import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { isDecimalUnit, parseQtyInput, type Unit } from '@khata/core';
import { useT } from '@/i18n';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export type QtyInputProps = {
  label: string;
  qtyMilli: number | null;
  unit: Unit;
  onChangeQty: (q: number | null) => void;
  error?: string | null;
};

function milliToInputText(qtyMilli: number | null): string {
  if (qtyMilli === null) return '';
  const whole = Math.floor(qtyMilli / 1000);
  const frac = qtyMilli % 1000;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(3, '0').replace(/0+$/, '')}`;
}

export function QtyInput({ label, qtyMilli, unit, onChangeQty, error }: QtyInputProps) {
  const t = useT();
  const [text, setText] = useState(() => milliToInputText(qtyMilli));
  const lastEmittedRef = useRef<number | null>(qtyMilli);

  useEffect(() => {
    if (lastEmittedRef.current === qtyMilli) return;
    lastEmittedRef.current = qtyMilli;
    setText(milliToInputText(qtyMilli));
  }, [qtyMilli]);

  const handleChange = (next: string) => {
    setText(next);
    const parsed = next.trim().length === 0 ? null : parseQtyInput(next, unit);
    lastEmittedRef.current = parsed;
    onChangeQty(parsed);
  };

  const invalid = text.trim().length > 0 && parseQtyInput(text, unit) === null;
  const shownError = error ?? (invalid ? t('ui.invalidQty', 'Enter a valid quantity') : null);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, shownError ? styles.boxError : null]}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={handleChange}
          placeholder="0"
          placeholderTextColor={colors.muted}
          keyboardType={isDecimalUnit(unit) ? 'decimal-pad' : 'number-pad'}
          accessibilityLabel={label}
        />
        <Text style={styles.unit}>{unit}</Text>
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
    gap: spacing.sm,
  },
  boxError: { borderColor: colors.danger },
  input: {
    flex: 1,
    minHeight: minTouch - 2,
    fontSize: fontSize.lg,
    fontWeight: '600',
    color: colors.text,
  },
  unit: { fontSize: fontSize.md, fontWeight: '600', color: colors.muted },
  error: { fontSize: fontSize.sm, color: colors.danger },
});
