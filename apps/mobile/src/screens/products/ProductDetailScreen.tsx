import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { formatDateTime, formatPaise, formatQty, type StockMoveItem } from '@khata/core';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  KeyValueRow,
  Screen,
  SectionHeader,
  showToast,
} from '@/components/ui';
import { useProduct, useStockMoves } from '@/data';
import { updateProduct } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, spacing } from '@/theme';

function moveIcon(kind: StockMoveItem['kind']): keyof typeof MaterialCommunityIcons.glyphMap {
  switch (kind) {
    case 'opening':
      return 'package-variant';
    case 'sale':
      return 'cart-plus';
    case 'restock':
      return 'plus';
    case 'count':
      return 'check-circle';
    case 'damage':
      return 'alert';
    case 'return':
      return 'swap-horizontal';
    default:
      return 'history';
  }
}

export default function ProductDetailScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const product = useProduct(id ?? '');
  const moves = useStockMoves(id ?? '');

  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!product) {
    return (
      <Screen title={t('product.title', 'Product')}>
        <EmptyState icon="package-variant" title={t('products.notFound', 'Product not found')} />
      </Screen>
    );
  }

  const handleArchive = () => {
    setConfirmArchive(false);
    setErrorMsg(null);
    setArchiving(true);
    try {
      const res = updateProduct(product.id, { archived: true });
      if (!res.ok) {
        setErrorMsg(res.error.message);
        showToast(res.error.message, 'error');
        return;
      }
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      showToast(t('products.archivedToast', 'Product archived'), 'success');
      if (router.canGoBack()) router.back();
      else router.replace(routes.products());
    } finally {
      setArchiving(false);
    }
  };

  return (
    <Screen title={product.name}>
      {errorMsg ? <ErrorBanner message={errorMsg} tone="danger" /> : null}

      <Card style={styles.summaryCard}>
        <View style={styles.stockHead}>
          <View style={styles.stockInfo}>
            <Text style={styles.mutedLabel}>{t('products.stock', 'Stock')}</Text>
            <Text style={[styles.bigStock, product.isNegative ? styles.danger : product.isLow ? styles.warn : null]}>
              {formatQty(product.stockMilli, product.unit)}
            </Text>
          </View>
          {product.isNegative ? (
            <Badge label={t('products.oversoldBadge', 'Oversold')} tone="danger" />
          ) : product.isLow ? (
            <Badge label={t('products.lowBadge', 'Low')} tone="warning" />
          ) : null}
        </View>

        <KeyValueRow
          label={t('products.pricePerUnit', 'Price per unit')}
          value={t('products.perUnit', '{price} / {unit}', {
            price: formatPaise(product.pricePaise),
            unit: product.unit,
          })}
        />
        <KeyValueRow
          label={t('products.lowStockLevel', 'Low-stock level')}
          value={formatQty(product.lowStockMilli, product.unit)}
        />
        <KeyValueRow
          label={t('products.category', 'Category')}
          value={product.category ?? t('common.none', 'None')}
        />
      </Card>

      <View style={styles.actions}>
        <View style={styles.actionRow}>
          <View style={styles.half}>
            <Button
              label={t('products.addStock', 'Add stock')}
              icon="plus"
              onPress={() => router.push(routes.stock(product.id))}
            />
          </View>
          <View style={styles.half}>
            <Button
              label={t('products.countStock', 'Count stock')}
              variant="secondary"
              icon="check"
              onPress={() => router.push(routes.stock(product.id))}
            />
          </View>
        </View>
        <View style={styles.actionRow}>
          <View style={styles.half}>
            <Button
              label={t('common.edit', 'Edit')}
              variant="secondary"
              icon="pencil"
              onPress={() => router.push(routes.productEdit(product.id))}
            />
          </View>
          <View style={styles.half}>
            <Button
              label={t('products.archive', 'Archive')}
              variant="danger"
              icon="delete"
              loading={archiving}
              onPress={() => setConfirmArchive(true)}
            />
          </View>
        </View>
      </View>

      <SectionHeader title={t('products.moves', 'Stock moves')} />

      {moves.length === 0 ? (
        <EmptyState icon="history" title={t('products.noMoves', 'No stock moves yet.')} />
      ) : (
        <Card style={styles.movesCard}>
          {moves.map((m, idx) => {
            const signedQty = `${m.deltaMilli > 0 ? '+' : ''}${formatQty(m.deltaMilli, product.unit)}`;
            const qtyColor = !m.active
              ? colors.muted
              : m.deltaMilli > 0
                ? colors.success
                : m.deltaMilli < 0
                  ? colors.danger
                  : colors.text;
            return (
              <View key={m.id} style={[styles.moveRow, idx > 0 && styles.moveBorder, !m.active && styles.voided]}>
                <MaterialCommunityIcons
                  name={moveIcon(m.kind)}
                  size={22}
                  color={m.active ? colors.primary : colors.muted}
                />
                <View style={styles.moveBody}>
                  <View style={styles.moveTop}>
                    <Text style={styles.moveKind}>{m.kind}</Text>
                    {!m.active ? <Badge label={t('products.voidedMove', 'Voided')} tone="neutral" /> : null}
                  </View>
                  <Text style={styles.moveMeta}>
                    {formatDateTime(m.at)} | {m.deviceName}
                  </Text>
                  {m.note ? <Text style={styles.moveNote}>{m.note}</Text> : null}
                </View>
                <Text style={[styles.moveDelta, { color: qtyColor }]}>{signedQty}</Text>
              </View>
            );
          })}
        </Card>
      )}

      <ConfirmDialog
        visible={confirmArchive}
        title={t('products.archive', 'Archive')}
        message={t('products.archiveConfirm', 'Archive this product?')}
        confirmLabel={t('products.archive', 'Archive')}
        tone="danger"
        onConfirm={handleArchive}
        onCancel={() => setConfirmArchive(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryCard: { gap: spacing.xs },
  stockHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm },
  stockInfo: { gap: 2 },
  mutedLabel: { fontSize: fontSize.sm, color: colors.muted },
  bigStock: { fontSize: fontSize.xxl, fontWeight: '700', color: colors.text },
  warn: { color: colors.warning },
  danger: { color: colors.danger },
  actions: { gap: spacing.sm },
  actionRow: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  movesCard: { padding: 0, overflow: 'hidden' },
  moveRow: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.md },
  moveBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  voided: { opacity: 0.55 },
  moveBody: { flex: 1, gap: 2 },
  moveTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  moveKind: { fontSize: fontSize.md, fontWeight: '600', color: colors.text, textTransform: 'capitalize' },
  moveMeta: { fontSize: fontSize.sm, color: colors.muted },
  moveNote: { fontSize: fontSize.sm, color: colors.text },
  moveDelta: { fontSize: fontSize.md, fontWeight: '700' },
});
