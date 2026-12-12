import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { formatPaise, formatQty, type ProductListItem } from '@khata/core';
import { useT } from '@/i18n';
import { colors, fontSize, radius, spacing } from '@/theme';

export type ProductTileProps = {
  product: ProductListItem;
  inCartQtyMilli?: number;
  onPress: () => void;
};

export function ProductTile({ product, inCartQtyMilli = 0, onPress }: ProductTileProps) {
  const t = useT();
  const lowStock = product.isLow || product.isNegative;

  const handlePress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('sale.addProductTile', 'Add {name}, {price} per {unit}', {
        name: product.name,
        price: formatPaise(product.pricePaise),
        unit: product.unit,
      })}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.tile,
        inCartQtyMilli > 0 && styles.inCart,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.top}>
        <Text style={styles.name} numberOfLines={2}>
          {product.name}
        </Text>
        {inCartQtyMilli > 0 ? (
          <View style={styles.qtyPill}>
            <Text style={styles.qtyText} numberOfLines={1}>
              {formatQty(inCartQtyMilli, product.unit)}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.bottom}>
        <Text style={styles.price} numberOfLines={1}>
          {`${formatPaise(product.pricePaise)}/${product.unit}`}
        </Text>
        <Text style={[styles.stock, lowStock && styles.lowStock]} numberOfLines={1}>
          {formatQty(product.stockMilli, product.unit)}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    minHeight: 102,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    padding: spacing.sm,
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  inCart: { borderColor: colors.primary, borderWidth: 2 },
  pressed: { opacity: 0.8 },
  top: { gap: spacing.xs },
  name: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  qtyPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: radius,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  qtyText: { fontSize: 12, fontWeight: '700', color: colors.primaryText },
  bottom: { gap: 2 },
  price: { fontSize: fontSize.sm, fontWeight: '700', color: colors.primary },
  stock: { fontSize: 12, color: colors.muted },
  lowStock: { color: colors.danger, fontWeight: '700' },
});
