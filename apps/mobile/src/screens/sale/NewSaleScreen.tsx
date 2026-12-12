import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import {
  WALKIN_CUSTOMER_ID,
  formatPaise,
  lineTotalOf,
  type SaleInput,
  type Warning,
} from '@khata/core';
import { CustomerPicker } from '@/components/CustomerPicker';
import { SaleCartEditor, type CartLine } from '@/components/SaleCartEditor';
import { AmountInput, Button, ConfirmDialog, MoneyText, Screen, showToast } from '@/components/ui';
import { useCustomer, useCustomers } from '@/data';
import { checkSale, recordSale } from '@/domain';
import { useT } from '@/i18n';
import { colors, fontSize, spacing } from '@/theme';

export default function NewSaleScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ customerId?: string }>();
  const [customerId, setCustomerId] = useState<string | null>(params.customerId ?? null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [paidNow, setPaidNow] = useState(false);
  const [paidCustom, setPaidCustom] = useState(false);
  const [customPaidPaise, setCustomPaidPaise] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingSave, setPendingSave] = useState<{ input: SaleInput; warnings: Warning[] } | null>(
    null,
  );

  const selectedDetail = useCustomer(customerId ?? '');
  const allCustomers = useCustomers({ search: '' });
  const selectedName =
    customerId === WALKIN_CUSTOMER_ID
      ? t('sale.walkIn', 'Walk-in (cash)')
      : selectedDetail?.name ??
        allCustomers.find((c) => c.id === customerId)?.name ??
        t('customer.title', 'Customer');

  const totalPaise = lines.reduce(
    (sum, l) => sum + lineTotalOf(l.qtyMilli, l.unitPricePaise),
    0,
  );

  const isWalkIn = customerId === WALKIN_CUSTOMER_ID;
  const effectivePaidNow = isWalkIn || paidNow;
  const paidAmountPaise = effectivePaidNow ? (paidCustom ? customPaidPaise : totalPaise) : 0;

  const handleCustomerChange = (nextId: string | null) => {
    setCustomerId(nextId);
    setPaidCustom(false);
    setCustomPaidPaise(null);
    if (nextId !== WALKIN_CUSTOMER_ID && nextId === null) {
      setPaidNow(false);
    }
  };

  const commitSale = (input: SaleInput) => {
    setSaving(true);
    try {
      const res = recordSale(input);
      if (res.ok) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        showToast(
          t('sale.savedToast', 'Saved {amount} for {name}', {
            amount: formatPaise(totalPaise),
            name: selectedName,
          }),
          'success',
        );
        router.back();
        return;
      }
      showToast(res.error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = () => {
    if (!customerId || lines.length === 0) return;
    if (effectivePaidNow && (paidAmountPaise === null || paidAmountPaise < 0)) {
      showToast(t('common.invalidAmount', 'Enter a valid amount'), 'error');
      return;
    }

    const input: SaleInput = {
      customerId,
      lines: lines.map((l) => ({
        productId: l.productId,
        qtyMilli: l.qtyMilli,
        unitPricePaise: l.unitPricePaise,
      })),
      note: null,
      paidNowPaise: paidAmountPaise ?? 0,
      paidMethod: 'cash',
    };

    const warnings = checkSale(input);
    if (warnings.length > 0) {
      setPendingSave({ input, warnings });
      return;
    }
    commitSale(input);
  };

  const canSave = customerId !== null && lines.length > 0 && (!effectivePaidNow || paidAmountPaise !== null);

  const footer = (
    <View style={styles.footer}>
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>{t('common.total', 'Total')}</Text>
        <MoneyText paise={totalPaise} size="xxl" />
      </View>

      {!isWalkIn ? (
        <View style={styles.paidRow}>
          <Text style={styles.paidLabel}>{t('sale.paidNow', 'Paid now')}</Text>
          <Switch
            value={paidNow}
            onValueChange={(on) => {
              setPaidNow(on);
              setPaidCustom(false);
              setCustomPaidPaise(on ? totalPaise : null);
            }}
            trackColor={{ false: colors.border, true: colors.primary }}
            accessibilityLabel={t('sale.paidNow', 'Paid now')}
          />
        </View>
      ) : null}

      {effectivePaidNow ? (
        <AmountInput
          label={t('sale.paidNow', 'Paid now')}
          valuePaise={paidAmountPaise}
          onChangePaise={(p) => {
            setPaidCustom(true);
            setCustomPaidPaise(p);
          }}
        />
      ) : null}

      <Button
        label={t('sale.save', 'Save sale')}
        icon="check"
        loading={saving}
        disabled={!canSave}
        onPress={handleSave}
      />
    </View>
  );

  return (
    <Screen title={t('sale.title', 'New sale')} scroll={false} footer={footer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <CustomerPicker value={customerId} onChange={handleCustomerChange} />
          <SaleCartEditor lines={lines} onChange={setLines} />
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmDialog
        visible={pendingSave !== null}
        title={t('sale.warningsTitle', 'Check before saving')}
        message={pendingSave ? pendingSave.warnings.map((w) => w.message).join('\n') : ''}
        confirmLabel={t('sale.sellAnyway', 'Sell anyway')}
        onConfirm={() => {
          const target = pendingSave;
          setPendingSave(null);
          if (target) commitSale(target.input);
        }}
        onCancel={() => setPendingSave(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  footer: { gap: spacing.sm },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  paidRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  paidLabel: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
});
