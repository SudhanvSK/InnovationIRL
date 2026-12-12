import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { formatPaise, formatQty, type ProductListItem } from '@khata/core';
import { Badge, Chip, EmptyState, Fab, ListRow, Screen, SearchBar } from '@/components/ui';
import { useProducts } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, spacing } from '@/theme';

export default function ProductListScreen() {
  const t = useT();
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const products = useProducts({ search, lowOnly });

  const renderItem = ({ item }: { item: ProductListItem }) => (
    <ListRow
      title={item.name}
      subtitle={t('products.perUnit', '{price} / {unit}', {
        price: formatPaise(item.pricePaise),
        unit: item.unit,
      })}
      right={
        <View style={styles.right}>
          <Text style={[styles.stock, item.isNegative ? styles.stockDanger : item.isLow ? styles.stockWarn : null]}>
            {formatQty(item.stockMilli, item.unit)}
          </Text>
          {item.isNegative ? (
            <Badge label={t('products.oversoldBadge', 'Oversold')} tone="danger" />
          ) : item.isLow ? (
            <Badge label={t('products.lowBadge', 'Low')} tone="warning" />
          ) : null}
        </View>
      }
      onPress={() => router.push(routes.product(item.id))}
    />
  );

  return (
    <Screen title={t('products.title', 'Products')} back={false} scroll={false}>
      <View style={styles.filters}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder={t('products.searchPlaceholder', 'Search products')}
        />
        <View style={styles.chipRow}>
          <Chip
            label={t('products.lowOnly', 'Low stock only')}
            selected={lowOnly}
            icon="alert-circle"
            onPress={() => setLowOnly((v) => !v)}
          />
        </View>
      </View>

      <FlatList
        data={products}
        keyExtractor={(p) => p.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="package-variant"
            title={
              search || lowOnly
                ? t('products.noMatch', 'No matching products.')
                : t('products.empty', 'No products yet.')
            }
            actionLabel={!search && !lowOnly ? t('products.addProduct', 'Add product') : undefined}
            onAction={!search && !lowOnly ? () => router.push(routes.newProduct()) : undefined}
          />
        }
      />

      <Fab
        icon="plus"
        label={t('products.addProduct', 'Add product')}
        onPress={() => router.push(routes.newProduct())}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { padding: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap' },
  listContent: { paddingBottom: 96, flexGrow: 1 },
  right: { alignItems: 'flex-end', gap: spacing.xs },
  stock: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  stockWarn: { color: colors.warning },
  stockDanger: { color: colors.danger },
});
