import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  LIMITS,
  formatPaise,
  formatQty,
  lineTotalOf,
  type ProductListItem,
  type Unit,
} from '@khata/core';
import { ProductTile } from '@/components/ProductTile';
import {
  AmountInput,
  Button,
  Card,
  EmptyState,
  ListRow,
  MoneyText,
  QtyStepper,
  SearchBar,
  SectionHeader,
} from '@/components/ui';
import { useFrequentProducts, useProducts } from '@/data';
import { useT } from '@/i18n';
import { colors, fontSize, radius, spacing } from '@/theme';

export type CartLine = {
  productId: string;
  name: string;
  unit: Unit;
  qtyMilli: number;
  unitPricePaise: number;
};

export type SaleCartEditorProps = {
  lines: CartLine[];
  onChange: (lines: CartLine[]) => void;
};

function chunkThree<T>(items: T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += 3) {
    rows.push(items.slice(i, i + 3));
  }
  return rows;
}

export function SaleCartEditor({ lines, onChange }: SaleCartEditorProps) {
  const t = useT();
  const [search, setSearch] = useState('');
  const [editingLine, setEditingLine] = useState<CartLine | null>(null);
  const [draftPricePaise, setDraftPricePaise] = useState<number | null>(null);

  const frequent = useFrequentProducts(12);
  const searchResults = useProducts({ search });

  const qtyByProduct = new Map<string, number>();
  for (const line of lines) {
    qtyByProduct.set(line.productId, (qtyByProduct.get(line.productId) ?? 0) + line.qtyMilli);
  }

  const addProduct = (product: ProductListItem) => {
    const existingIdx = lines.findIndex((l) => l.productId === product.id);
    if (existingIdx >= 0) {
      onChange(
        lines.map((l, idx) =>
          idx === existingIdx ? { ...l, qtyMilli: l.qtyMilli + 1000 } : l,
        ),
      );
      return;
    }
    onChange([
      ...lines,
      {
        productId: product.id,
        name: product.name,
        unit: product.unit,
        qtyMilli: 1000,
        unitPricePaise: product.pricePaise,
      },
    ]);
  };

  const updateQty = (productId: string, qtyMilli: number) => {
    onChange(lines.map((l) => (l.productId === productId ? { ...l, qtyMilli } : l)));
  };

  const removeLine = (productId: string) => {
    onChange(lines.filter((l) => l.productId !== productId));
  };

  const openPriceModal = (line: CartLine) => {
    setEditingLine(line);
    setDraftPricePaise(line.unitPricePaise);
  };

  const savePrice = () => {
    if (
      !editingLine ||
      draftPricePaise === null ||
      draftPricePaise <= 0 ||
      draftPricePaise > LIMITS.maxUnitPricePaise
    ) {
      return;
    }
    onChange(
      lines.map((l) =>
        l.productId === editingLine.productId ? { ...l, unitPricePaise: draftPricePaise } : l,
      ),
    );
    setEditingLine(null);
  };

  const frequentRows = chunkThree(frequent);
  const trimmed = search.trim();
  const priceInvalid =
    draftPricePaise === null ||
    draftPricePaise <= 0 ||
    draftPricePaise > LIMITS.maxUnitPricePaise;

  return (
    <View style={styles.wrap}>
      <SectionHeader title={t('sale.frequentProducts', 'Frequent items')} />
      {frequent.length === 0 ? (
        <Card>
          <EmptyState
            icon="package-variant"
            title={t('sale.noFrequentProducts', 'No frequent items yet')}
            message={t('sale.searchToAdd', 'Use search below to add items.')}
          />
        </Card>
      ) : (
        <View style={styles.grid}>
          {frequentRows.map((row, rowIndex) => (
            <View key={rowIndex} style={styles.gridRow}>
              {row.map((product) => (
                <ProductTile
                  key={product.id}
                  product={product}
                  inCartQtyMilli={qtyByProduct.get(product.id) ?? 0}
                  onPress={() => addProduct(product)}
                />
              ))}
              {row.length < 3
                ? Array.from({ length: 3 - row.length }, (_, idx) => (
                    <View key={`spacer-${idx}`} style={styles.spacer} />
                  ))
                : null}
            </View>
          ))}
        </View>
      )}

      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder={t('sale.searchProducts', 'Search other products')}
      />

      {trimmed.length > 0 ? (
        <Card style={styles.searchCard}>
          {searchResults.length === 0 ? (
            <EmptyState
              icon="package-variant"
              title={t('sale.emptyProducts', 'No products found.')}
            />
          ) : (
            searchResults.slice(0, 8).map((p) => (
              <ListRow
                key={p.id}
                title={p.name}
                subtitle={`${formatPaise(p.pricePaise)} / ${p.unit} · ${formatQty(p.stockMilli, p.unit)}`}
                onPress={() => {
                  addProduct(p);
                  setSearch('');
                }}
              />
            ))
          )}
        </Card>
      ) : null}

      <SectionHeader title={`${t('sale.cart', 'Cart')} (${lines.length})`} />

      {lines.length === 0 ? (
        <Card>
          <EmptyState
            icon="cart-plus"
            title={t('sale.cartEmpty', 'Cart is empty')}
            message={t('sale.addProductHint', 'Tap a product to add')}
          />
        </Card>
      ) : (
        <View style={styles.cartList}>
          {lines.map((line) => (
            <Card key={line.productId} style={styles.lineCard}>
              <View style={styles.lineTop}>
                <Text style={styles.lineName} numberOfLines={2}>
                  {line.name}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('sale.removeItem', 'Remove {name}', { name: line.name })}
                  hitSlop={10}
                  onPress={() => removeLine(line.productId)}
                  style={({ pressed }) => [styles.removeBtn, pressed && styles.pressed]}
                >
                  <MaterialCommunityIcons
                    name="delete"
                    size={22}
                    color={colors.danger}
                    accessibilityLabel={t('sale.removeItem', 'Remove {name}', { name: line.name })}
                  />
                </Pressable>
              </View>

              <View style={styles.lineBottom}>
                <QtyStepper
                  qtyMilli={line.qtyMilli}
                  unit={line.unit}
                  onChange={(q) => updateQty(line.productId, q)}
                />

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('sale.changeUnitPrice', 'Change unit price')}
                  hitSlop={8}
                  onPress={() => openPriceModal(line)}
                  style={({ pressed }) => [styles.priceBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.unitPriceText}>
                    {`${formatPaise(line.unitPricePaise)}/${line.unit}`}
                  </Text>
                  <MaterialCommunityIcons
                    name="pencil"
                    size={16}
                    color={colors.primary}
                    accessibilityLabel={t('sale.changeUnitPrice', 'Change unit price')}
                  />
                </Pressable>

                <MoneyText paise={lineTotalOf(line.qtyMilli, line.unitPricePaise)} size="lg" />
              </View>
            </Card>
          ))}
        </View>
      )}

      <Modal
        visible={editingLine !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingLine(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>{editingLine?.name ?? ''}</Text>
            <AmountInput
              label={t('sale.changeUnitPrice', 'Change unit price')}
              valuePaise={draftPricePaise}
              onChangePaise={setDraftPricePaise}
              autoFocus
            />
            <View style={styles.dialogActions}>
              <View style={styles.dialogBtn}>
                <Button
                  label={t('common.cancel', 'Cancel')}
                  variant="secondary"
                  onPress={() => setEditingLine(null)}
                />
              </View>
              <View style={styles.dialogBtn}>
                <Button
                  label={t('common.save', 'Save')}
                  disabled={priceInvalid}
                  onPress={savePrice}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  grid: { gap: spacing.sm },
  gridRow: { flexDirection: 'row', gap: spacing.sm },
  spacer: { flex: 1 },
  searchCard: { padding: 0, overflow: 'hidden' },
  cartList: { gap: spacing.sm },
  lineCard: { padding: spacing.md, gap: spacing.sm },
  lineTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  lineName: { flex: 1, fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  removeBtn: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  lineBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  priceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unitPriceText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(17, 24, 39, 0.5)',
  },
  dialog: {
    backgroundColor: colors.card,
    borderRadius: radius,
    padding: spacing.lg,
    gap: spacing.md,
  },
  dialogTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  dialogActions: { flexDirection: 'row', gap: spacing.md },
  dialogBtn: { flex: 1 },
});
