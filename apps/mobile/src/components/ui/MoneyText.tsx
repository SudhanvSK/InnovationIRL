// GOLDEN: every amount on screen. Paise in, formatted rupees out. Balances: due (positive) red, advance (negative) green.
import { StyleSheet, Text } from 'react-native';
import { formatPaise } from '@khata/core';
import { colors, fontSize } from '@/theme';

export type MoneyTextProps = {
  paise: number;
  /** 'balance' colors by sign (due red, advance green); 'plain' is always text color. */
  kind?: 'balance' | 'plain';
  size?: keyof typeof fontSize;
  bold?: boolean;
};

export function MoneyText({ paise, kind = 'plain', size = 'md', bold = true }: MoneyTextProps) {
  const color = kind === 'balance' ? (paise > 0 ? colors.danger : paise < 0 ? colors.success : colors.muted) : colors.text;
  const value = kind === 'balance' ? formatPaise(Math.abs(paise)) : formatPaise(paise);
  return (
    <Text style={[styles.text, { color, fontSize: fontSize[size], fontWeight: bold ? '700' : '400' }]} accessibilityLabel={value}>
      {value}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontVariant: ['tabular-nums'] },
});
