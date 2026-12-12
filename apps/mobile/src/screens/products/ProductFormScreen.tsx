import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { LIMITS, type ProductDetail, type ProductUpdateInput, type Unit } from '@khata/core';
import {
  AmountInput,
  Button,
  Chip,
  EmptyState,
  ErrorBanner,
  QtyInput,
  Screen,
  TextField,
  showToast,
} from '@/components/ui';
import { useProduct } from '@/data';
import { createProduct, updateProduct } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, spacing } from '@/theme';

const UNITS: readonly Unit[] = ['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'dozen'];
const CATEGORIES = [
  'Grains',
  'Pulses',
  'Oil',
  'Essentials',
  'Spices',
  'Dairy',
  'Snacks',
  'Household',
  'Personal care',
  'Vegetables',
  'Other',
] as const;

export default function ProductFormScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const existing = useProduct(id ?? '');

  if (isEdit && !existing) {
    return (
      <Screen title={t('products.editProduct', 'Edit product')}>
        <EmptyState icon="package-variant" title={t('products.notFound', 'Product not found')} />
      </Screen>
    );
  }

  return <ProductFormBody key={existing?.id ?? 'new'} existing={existing} isEdit={isEdit} />;
}

function ProductFormBody({ existing, isEdit }: { existing: ProductDetail | null; isEdit: boolean }) {
  const t = useT();
  const [name, setName] = useState(() => existing?.name ?? '');
  const [unit, setUnit] = useState<Unit>(() => existing?.unit ?? 'pcs');
  const [pricePaise, setPricePaise] = useState<number | null>(() => existing?.pricePaise ?? null);
  const [lowStockMilli, setLowStockMilli] = useState<number | null>(() => existing?.lowStockMilli ?? 0);
  const [category, setCategory] = useState<string | null>(() => existing?.category ?? null);
  const [openingStockMilli, setOpeningStockMilli] = useState<number | null>(0);

  const [nameError, setNameError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [lowError, setLowError] = useState<string | null>(null);
  const [openingError, setOpeningError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = () => {
    setNameError(null);
    setPriceError(null);
    setLowError(null);
    setOpeningError(null);
    setSubmitError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError(t('products.nameRequired', 'Enter a product name'));
      return;
    }
    if (pricePaise === null || pricePaise < 1 || pricePaise > LIMITS.maxUnitPricePaise) {
      setPriceError(t('products.priceRequired', 'Enter a valid price'));
      return;
    }
    const lowStock = lowStockMilli ?? 0;
    if (lowStock < 0 || lowStock > LIMITS.maxQtyMilli) {
      setLowError(t('products.qtyLimit', 'Quantity exceeds limit'));
      return;
    }
    const openingStock = openingStockMilli ?? 0;
    if (!isEdit && (openingStock < 0 || openingStock > LIMITS.maxQtyMilli)) {
      setOpeningError(t('products.qtyLimit', 'Quantity exceeds limit'));
      return;
    }

    setSaving(true);
    try {
      if (isEdit && existing) {
        const patch: ProductUpdateInput = {};
        if (trimmedName !== existing.name) patch.name = trimmedName;
        if (unit !== existing.unit) patch.unit = unit;
        if (pricePaise !== existing.pricePaise) patch.pricePaise = pricePaise;
        if (lowStock !== existing.lowStockMilli) patch.lowStockMilli = lowStock;
        if (category !== existing.category) patch.category = category;

        if (Object.keys(patch).length === 0) {
          showToast(t('adjust.noChange', 'No change'), 'info');
          return;
        }
        const res = updateProduct(existing.id, patch);
        if (!res.ok) {
          setSubmitError(res.error.message);
          showToast(res.error.message, 'error');
          return;
        }
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        showToast(t('products.updatedToast', 'Product updated'), 'success');
      } else {
        const res = createProduct({
          name: trimmedName,
          unit,
          pricePaise,
          lowStockMilli: lowStock,
          category,
          openingStockMilli: openingStock,
        });
        if (!res.ok) {
          setSubmitError(res.error.message);
          showToast(res.error.message, 'error');
          return;
        }
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        showToast(t('products.createdToast', 'Product added'), 'success');
      }

      if (router.canGoBack()) router.back();
      else router.replace(routes.products());
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      title={isEdit ? t('products.editProduct', 'Edit product') : t('products.newProduct', 'New product')}
      footer={
        <Button
          label={t('products.save', 'Save product')}
          icon="check"
          loading={saving}
          disabled={saving}
          onPress={handleSave}
        />
      }
    >
      {submitError ? <ErrorBanner message={submitError} tone="danger" /> : null}

      <TextField
        label={t('products.name', 'Product name')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setNameError(null);
        }}
        placeholder={t('products.namePlaceholder', 'e.g. Toor Dal')}
        error={nameError}
        maxLength={LIMITS.nameMax}
        autoFocus={!isEdit}
      />

      <View style={styles.fieldWrap}>
        <Text style={styles.groupLabel}>{t('products.unit', 'Unit')}</Text>
        <View style={styles.chipsWrap}>
          {UNITS.map((u) => (
            <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(u)} />
          ))}
        </View>
      </View>

      <AmountInput
        label={t('products.pricePerUnit', 'Price per unit')}
        valuePaise={pricePaise}
        onChangePaise={(p) => {
          setPricePaise(p);
          setPriceError(null);
        }}
        error={priceError}
      />

      <QtyInput
        label={t('products.lowStockLevel', 'Low-stock level')}
        qtyMilli={lowStockMilli}
        unit={unit}
        onChangeQty={(q) => {
          setLowStockMilli(q);
          setLowError(null);
        }}
        error={lowError}
      />

      {!isEdit ? (
        <QtyInput
          label={t('products.openingStock', 'Opening stock')}
          qtyMilli={openingStockMilli}
          unit={unit}
          onChangeQty={(q) => {
            setOpeningStockMilli(q);
            setOpeningError(null);
          }}
          error={openingError}
        />
      ) : null}

      <View style={styles.fieldWrap}>
        <Text style={styles.groupLabel}>{t('products.category', 'Category')}</Text>
        <View style={styles.chipsWrap}>
          {CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              label={cat}
              selected={category === cat}
              onPress={() => setCategory((prev) => (prev === cat ? null : cat))}
            />
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fieldWrap: { gap: spacing.xs },
  groupLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
