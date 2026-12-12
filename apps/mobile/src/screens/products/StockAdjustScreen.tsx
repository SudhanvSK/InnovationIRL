import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { formatQty, LIMITS, type StockReason } from '@khata/core';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  KeyValueRow,
  QtyInput,
  Screen,
  Segmented,
  TextField,
  showToast,
} from '@/components/ui';
import { useProduct } from '@/data';
import { adjustStock } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, spacing } from '@/theme';

type AdjMode = 'add' | 'count' | 'remove';
type RemoveReason = 'damage' | 'return' | 'other';

export default function StockAdjustScreen() {
  const t = useT();
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const product = useProduct(productId ?? '');

  const [adjMode, setAdjMode] = useState<AdjMode>('add');
  const [qtyMilli, setQtyMilli] = useState<number | null>(null);
  const [removeReason, setRemoveReason] = useState<RemoveReason>('damage');
  const [note, setNote] = useState('');
  const [qtyError, setQtyError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!product) {
    return (
      <Screen title={t('stock.title', 'Adjust stock')}>
        <EmptyState icon="package-variant" title={t('products.notFound', 'Product not found')} />
      </Screen>
    );
  }

  const nextStockMilli = (() => {
    if (qtyMilli === null) return null;
    if (adjMode === 'add') return product.stockMilli + qtyMilli;
    if (adjMode === 'count') return qtyMilli;
    return product.stockMilli - qtyMilli;
  })();

  const resolvedReason = (): StockReason => {
    if (adjMode === 'add') return 'restock';
    if (adjMode === 'count') return 'count';
    return removeReason;
  };

  const handleSave = () => {
    setQtyError(null);
    setSubmitError(null);

    if (qtyMilli === null) {
      setQtyError(t('products.enterQty', 'Enter a valid quantity'));
      return;
    }
    if (adjMode !== 'count' && qtyMilli <= 0) {
      setQtyError(t('products.qtyPositive', 'Enter a quantity greater than 0'));
      return;
    }
    if (qtyMilli > LIMITS.maxQtyMilli) {
      setQtyError(t('products.qtyLimit', 'Quantity exceeds limit'));
      return;
    }

    const mode = adjMode === 'count' ? 'count' : 'delta';
    const valueMilli = adjMode === 'remove' ? -qtyMilli : qtyMilli;

    setSaving(true);
    try {
      const res = adjustStock({
        productId: product.id,
        mode,
        valueMilli,
        reason: resolvedReason(),
        note: note.trim() ? note.trim() : null,
      });
      if (!res.ok) {
        setSubmitError(res.error.message);
        showToast(res.error.message, 'error');
        return;
      }
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      showToast(t('products.stockUpdatedToast', 'Stock updated'), 'success');
      if (router.canGoBack()) router.back();
      else router.replace(routes.product(product.id));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title={t('products.adjustTitle', 'Adjust stock')}
      footer={
        <Button
          label={t('products.adjustSave', 'Save stock')}
          icon="check"
          loading={saving}
          disabled={qtyMilli === null || saving}
          onPress={handleSave}
        />
      }
    >
      {submitError ? <ErrorBanner message={submitError} tone="danger" /> : null}

      <Card style={styles.productCard}>
        <Text style={styles.productName}>{product.name}</Text>
        <KeyValueRow
          label={t('products.stock', 'Stock')}
          value={formatQty(product.stockMilli, product.unit)}
        />
      </Card>

      <Segmented<AdjMode>
        value={adjMode}
        onChange={(m) => {
          setAdjMode(m);
          setQtyError(null);
          setSubmitError(null);
        }}
        options={[
          { value: 'add', label: t('products.addStock', 'Add stock') },
          { value: 'count', label: t('products.setCountedStock', 'Set counted stock') },
          { value: 'remove', label: t('products.removeStock', 'Remove') },
        ]}
      />

      {adjMode === 'remove' ? (
        <View style={styles.fieldWrap}>
          <Text style={styles.groupLabel}>{t('adjust.reason', 'Reason')}</Text>
          <View style={styles.chipsWrap}>
            <Chip
              label={t('products.reasonDamage', 'Damage')}
              selected={removeReason === 'damage'}
              onPress={() => setRemoveReason('damage')}
            />
            <Chip
              label={t('products.reasonReturn', 'Return')}
              selected={removeReason === 'return'}
              onPress={() => setRemoveReason('return')}
            />
            <Chip
              label={t('products.reasonOther', 'Other')}
              selected={removeReason === 'other'}
              onPress={() => setRemoveReason('other')}
            />
          </View>
        </View>
      ) : null}

      <QtyInput
        label={adjMode === 'count' ? t('products.setCountedStock', 'Set counted stock') : t('products.quantity', 'Quantity')}
        qtyMilli={qtyMilli}
        unit={product.unit}
        onChangeQty={(q) => {
          setQtyMilli(q);
          setQtyError(null);
          setSubmitError(null);
        }}
        error={qtyError}
      />

      {nextStockMilli !== null ? (
        <Card style={styles.previewCard}>
          <Text style={styles.previewText}>
            {t('products.preview', '{before} -> {after}', {
              before: formatQty(product.stockMilli, product.unit),
              after: formatQty(nextStockMilli, product.unit),
            })}
          </Text>
        </Card>
      ) : null}

      <TextField
        label={t('payment.note', 'Note (optional)')}
        value={note}
        onChangeText={setNote}
        placeholder={t('products.notePlaceholder', 'Supplier or reason note')}
        maxLength={LIMITS.noteMax}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  productCard: { gap: spacing.xs },
  productName: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  fieldWrap: { gap: spacing.xs },
  groupLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  previewCard: { backgroundColor: colors.bg },
  previewText: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
});
