import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { formatPaise, LIMITS, WALKIN_CUSTOMER_ID } from '@khata/core';
import {
  AmountInput,
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorBanner,
  KeyValueRow,
  ListRow,
  MoneyText,
  Screen,
  SearchBar,
  SectionHeader,
  Segmented,
  TextField,
  showToast,
} from '@/components/ui';
import { useCustomer, useCustomers } from '@/data';
import { adjustBalance } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, spacing } from '@/theme';

type AdjustMode = 'set' | 'delta';
type DeltaSign = 'add' | 'reduce';
type ReasonKey = 'matched' | 'opening' | 'discount' | 'other';

export default function AdjustBalanceScreen() {
  const t = useT();
  const { customerId: paramCustomerId } = useLocalSearchParams<{ customerId?: string }>();
  const initialId = paramCustomerId && paramCustomerId !== WALKIN_CUSTOMER_ID ? paramCustomerId : null;

  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const [pickingCustomer, setPickingCustomer] = useState<boolean>(!initialId);
  const [search, setSearch] = useState('');

  const [mode, setMode] = useState<AdjustMode>('set');
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [isAdvance, setIsAdvance] = useState(false);
  const [deltaSign, setDeltaSign] = useState<DeltaSign>('add');
  const [reasonKey, setReasonKey] = useState<ReasonKey>('matched');
  const [customReason, setCustomReason] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const customer = useCustomer(selectedId ?? '');
  const customers = useCustomers({ search, sort: 'name' }).filter((c) => c.id !== WALKIN_CUSTOMER_ID && !c.archived);

  const reasonLabel = (key: ReasonKey): string => {
    switch (key) {
      case 'matched':
        return t('adjust.reasonMatched', 'Matched with paper book');
      case 'opening':
        return t('adjust.reasonOpening', 'Opening balance');
      case 'discount':
        return t('adjust.reasonDiscount', 'Discount given');
      case 'other':
        return t('adjust.reasonOther', 'Other');
    }
  };

  const targetBalancePaise = (() => {
    if (!customer || amountPaise === null) return null;
    if (mode === 'set') {
      const signed = isAdvance ? -amountPaise : amountPaise;
      return Object.is(signed, -0) ? 0 : signed;
    }
    return customer.balancePaise + (deltaSign === 'add' ? amountPaise : -amountPaise);
  })();

  const deltaPaise = customer && targetBalancePaise !== null ? targetBalancePaise - customer.balancePaise : null;
  const noChange = deltaPaise === 0;

  const handleAmountChange = (p: number | null) => {
    setAmountPaise(p);
    setAmountError(null);
    setSubmitError(null);
  };

  const handleSave = () => {
    setSubmitError(null);
    setAmountError(null);
    setReasonError(null);

    if (!customer || customer.id === WALKIN_CUSTOMER_ID) {
      const msg = t('payment.selectCustomerError', 'Select a customer first');
      setSubmitError(msg);
      showToast(msg, 'error');
      return;
    }
    if (amountPaise === null || targetBalancePaise === null) {
      setAmountError(t('adjust.enterAmount', 'Enter a valid amount'));
      return;
    }
    if (amountPaise > LIMITS.maxAmountPaise || (deltaPaise !== null && Math.abs(deltaPaise) > LIMITS.maxAmountPaise)) {
      setAmountError(t('adjust.amountTooLarge', 'Amount exceeds maximum limit'));
      return;
    }
    if (noChange) {
      return;
    }
    const reason = reasonKey === 'other' ? customReason.trim() : reasonLabel(reasonKey);
    if (!reason) {
      setReasonError(t('adjust.enterReason', 'Enter a reason'));
      return;
    }

    setSaving(true);
    try {
      const res = adjustBalance({
        customerId: customer.id,
        targetBalancePaise,
        reason,
      });
      if (!res.ok) {
        setSubmitError(res.error.message);
        showToast(res.error.message, 'error');
        return;
      }
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      showToast(t('adjust.savedToast', 'Balance adjusted for {name}', { name: customer.name }), 'success');
      if (router.canGoBack()) router.back();
      else router.replace(routes.customer(customer.id));
    } finally {
      setSaving(false);
    }
  };

  const balanceLabel = (balancePaise: number) =>
    balancePaise > 0
      ? t('customers.due', 'Due')
      : balancePaise < 0
        ? t('customers.advance', 'Advance')
        : t('customers.settled', 'Settled');

  const signedDeltaText = deltaPaise === null ? '' : deltaPaise > 0 ? `+${formatPaise(deltaPaise)}` : formatPaise(deltaPaise);

  return (
    <Screen
      title={t('adjust.title', 'Balance adjustment')}
      footer={
        <Button
          label={t('adjust.save', 'Save adjustment')}
          icon="check"
          loading={saving}
          disabled={!customer || targetBalancePaise === null || noChange || saving}
          onPress={handleSave}
        />
      }
    >
      {submitError ? <ErrorBanner message={submitError} tone="danger" /> : null}

      <SectionHeader
        title={t('payment.customer', 'Customer')}
        right={
          !paramCustomerId && customer && !pickingCustomer ? (
            <Button label={t('common.change', 'Change')} variant="ghost" onPress={() => setPickingCustomer(true)} />
          ) : null
        }
      />

      {customer && !pickingCustomer ? (
        <Card style={styles.customerCard}>
          <View style={styles.customerHeader}>
            <Avatar name={customer.name} />
            <View style={styles.customerMeta}>
              <Text style={styles.customerName} numberOfLines={2}>
                {customer.name}
              </Text>
              {customer.phone ? <Text style={styles.customerPhone}>{customer.phone}</Text> : null}
            </View>
          </View>
          <KeyValueRow
            label={t('adjust.currentBalance', 'Current balance')}
            value={
              <View style={styles.balanceRow}>
                <MoneyText paise={customer.balancePaise} kind="balance" size="lg" />
                <Text style={styles.balanceHint}>{balanceLabel(customer.balancePaise)}</Text>
              </View>
            }
          />
        </Card>
      ) : (
        <View style={styles.pickerSection}>
          <SearchBar
            value={search}
            onChangeText={setSearch}
            placeholder={t('customers.search', 'Search name or phone')}
          />
          {customers.length === 0 ? (
            <EmptyState
              icon="account-group"
              title={t('customers.emptyTitle', 'No customers yet')}
              message={t('payment.noCustomerHint', 'Add a customer or insert dev fixtures in Judge panel.')}
              actionLabel={t('customers.add', 'Add customer')}
              onAction={() => router.push(routes.newCustomer())}
            />
          ) : (
            <Card style={styles.listCard}>
              {customers.slice(0, 20).map((c) => (
                <ListRow
                  key={c.id}
                  title={c.name}
                  subtitle={c.phone}
                  right={<MoneyText paise={c.balancePaise} kind="balance" size="md" />}
                  onPress={() => {
                    setSelectedId(c.id);
                    setPickingCustomer(false);
                    setSubmitError(null);
                  }}
                />
              ))}
            </Card>
          )}
        </View>
      )}

      {customer && !pickingCustomer ? (
        <View style={styles.formSection}>
          <Segmented<AdjustMode>
            value={mode}
            onChange={(m) => {
              setMode(m);
              setAmountError(null);
              setSubmitError(null);
            }}
            options={[
              { value: 'set', label: t('adjust.setBalanceTo', 'Set balance to') },
              { value: 'delta', label: t('adjust.addOrReduce', 'Add or reduce') },
            ]}
          />

          {mode === 'delta' ? (
            <Segmented<DeltaSign>
              value={deltaSign}
              onChange={(s) => {
                setDeltaSign(s);
                setSubmitError(null);
              }}
              options={[
                { value: 'add', label: `+ ${t('adjust.addAmount', 'Add')}` },
                { value: 'reduce', label: `- ${t('adjust.reduceAmount', 'Reduce')}` },
              ]}
            />
          ) : null}

          <AmountInput
            label={mode === 'set' ? t('adjust.setBalanceTo', 'Set balance to') : t('adjust.amount', 'Amount')}
            valuePaise={amountPaise}
            onChangePaise={handleAmountChange}
            error={amountError}
            autoFocus
          />

          {mode === 'set' ? (
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>{t('adjust.advanceSwitch', 'This is an advance (customer paid extra)')}</Text>
              <Switch value={isAdvance} onValueChange={setIsAdvance} />
            </View>
          ) : null}

          {targetBalancePaise !== null && deltaPaise !== null ? (
            <Card style={styles.previewCard}>
              <Text style={styles.previewText}>
                {t('adjust.preview', '{before} -> {after} ({delta})', {
                  before: formatPaise(customer.balancePaise),
                  after: formatPaise(targetBalancePaise),
                  delta: signedDeltaText,
                })}
              </Text>
              {noChange ? <Text style={styles.noChangeText}>{t('adjust.noChange', 'No change')}</Text> : null}
            </Card>
          ) : null}

          <View style={styles.fieldWrap}>
            <Text style={styles.groupLabel}>{t('adjust.reason', 'Reason')}</Text>
            <View style={styles.chipsWrap}>
              {(['matched', 'opening', 'discount', 'other'] as const).map((k) => (
                <Chip
                  key={k}
                  label={reasonLabel(k)}
                  selected={reasonKey === k}
                  onPress={() => {
                    setReasonKey(k);
                    setReasonError(null);
                  }}
                />
              ))}
            </View>
          </View>

          {reasonKey === 'other' ? (
            <TextField
              label={t('adjust.otherReason', 'Custom reason')}
              value={customReason}
              onChangeText={(txt) => {
                setCustomReason(txt);
                setReasonError(null);
              }}
              placeholder={t('adjust.otherPlaceholder', 'Enter reason')}
              error={reasonError}
              maxLength={LIMITS.nameMax}
            />
          ) : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  customerCard: { gap: spacing.sm },
  customerHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  customerMeta: { flex: 1, gap: 2 },
  customerName: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  customerPhone: { fontSize: fontSize.sm, color: colors.muted },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  balanceHint: { fontSize: fontSize.sm, color: colors.muted },
  pickerSection: { gap: spacing.md },
  listCard: { padding: 0, overflow: 'hidden' },
  formSection: { gap: spacing.md },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  switchLabel: { flex: 1, fontSize: fontSize.md, color: colors.text },
  previewCard: { backgroundColor: colors.bg, gap: spacing.xs },
  previewText: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  noChangeText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.warning },
  fieldWrap: { gap: spacing.xs },
  groupLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
