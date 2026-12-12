import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { formatPaise, LIMITS, WALKIN_CUSTOMER_ID, type PayMethod } from '@khata/core';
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
import { useCustomer, useCustomers, useRecentCustomers } from '@/data';
import { recordPayment } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, spacing } from '@/theme';

const QUICK_AMOUNTS = [10_000, 50_000, 100_000] as const;

export default function NewPaymentScreen() {
  const t = useT();
  const { customerId: paramCustomerId } = useLocalSearchParams<{ customerId?: string }>();
  const initialId = paramCustomerId && paramCustomerId !== WALKIN_CUSTOMER_ID ? paramCustomerId : null;

  const [selectedId, setSelectedId] = useState<string | null>(initialId);
  const [pickingCustomer, setPickingCustomer] = useState<boolean>(!initialId);
  const [search, setSearch] = useState('');
  const [amountPaise, setAmountPaise] = useState<number | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [method, setMethod] = useState<PayMethod>('cash');
  const [note, setNote] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedCustomer = useCustomer(selectedId ?? '');
  const recentCustomers = useRecentCustomers(6).filter((c) => c.id !== WALKIN_CUSTOMER_ID && !c.archived);
  const searchedCustomers = useCustomers({ search, sort: 'name' }).filter((c) => c.id !== WALKIN_CUSTOMER_ID && !c.archived);

  const selectCustomer = (id: string) => {
    setSelectedId(id);
    setPickingCustomer(false);
    setSubmitError(null);
  };

  const handleAmountChange = (p: number | null) => {
    setAmountPaise(p);
    setAmountError(null);
    setSubmitError(null);
  };

  const handleSave = () => {
    setSubmitError(null);
    if (!selectedId || !selectedCustomer || selectedId === WALKIN_CUSTOMER_ID) {
      const msg = t('payment.selectCustomerError', 'Select a customer first');
      setSubmitError(msg);
      showToast(msg, 'error');
      return;
    }
    if (amountPaise === null || amountPaise < 1) {
      const msg = t('payment.enterAmount', 'Enter a valid amount');
      setAmountError(msg);
      return;
    }
    if (amountPaise > LIMITS.maxAmountPaise) {
      const msg = t('payment.amountTooLarge', 'Amount exceeds maximum limit');
      setAmountError(msg);
      return;
    }

    setSaving(true);
    try {
      const res = recordPayment({
        customerId: selectedCustomer.id,
        amountPaise,
        method,
        note: note.trim() ? note.trim() : null,
      });
      if (!res.ok) {
        setSubmitError(res.error.message);
        showToast(res.error.message, 'error');
        return;
      }
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      if (res.value.warnings.length > 0) {
        showToast(res.value.warnings.map((w) => w.message).join(' '), 'info');
      } else {
        showToast(
          t('payment.receivedToast', 'Received {amount} from {name}', {
            amount: formatPaise(amountPaise),
            name: selectedCustomer.name,
          }),
          'success',
        );
      }
      if (router.canGoBack()) router.back();
      else router.replace(routes.customers());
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

  return (
    <Screen
      title={t('payment.title', 'Receive payment')}
      footer={
        <Button
          label={t('payment.save', 'Save payment')}
          icon="cash-plus"
          loading={saving}
          disabled={!selectedCustomer || saving}
          onPress={handleSave}
        />
      }
    >
      {submitError ? <ErrorBanner message={submitError} tone="danger" /> : null}

      <SectionHeader
        title={t('payment.customer', 'Customer')}
        right={
          selectedCustomer && !pickingCustomer ? (
            <Button
              label={t('common.change', 'Change')}
              variant="ghost"
              onPress={() => setPickingCustomer(true)}
            />
          ) : null
        }
      />

      {selectedCustomer && !pickingCustomer ? (
        <Card style={styles.customerCard}>
          <View style={styles.customerHeader}>
            <Avatar name={selectedCustomer.name} />
            <View style={styles.customerMeta}>
              <Text style={styles.customerName} numberOfLines={2}>
                {selectedCustomer.name}
              </Text>
              {selectedCustomer.phone ? <Text style={styles.customerPhone}>{selectedCustomer.phone}</Text> : null}
            </View>
          </View>
          <KeyValueRow
            label={t('payment.currentBalance', 'Current balance')}
            value={
              <View style={styles.balanceRow}>
                <MoneyText paise={selectedCustomer.balancePaise} kind="balance" size="lg" />
                <Text style={styles.balanceHint}>{balanceLabel(selectedCustomer.balancePaise)}</Text>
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

          {!search.trim() && recentCustomers.length > 0 ? (
            <View style={styles.chipsGroup}>
              <Text style={styles.groupLabel}>{t('payment.recentCustomers', 'Recent customers')}</Text>
              <View style={styles.chipsWrap}>
                {recentCustomers.map((c) => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    selected={c.id === selectedId}
                    onPress={() => selectCustomer(c.id)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {searchedCustomers.length === 0 ? (
            <EmptyState
              icon="account-group"
              title={t('customers.emptyTitle', 'No customers yet')}
              message={t('payment.noCustomerHint', 'Add a customer or insert dev fixtures in Judge panel.')}
              actionLabel={t('customers.add', 'Add customer')}
              onAction={() => router.push(routes.newCustomer())}
            />
          ) : (
            <Card style={styles.listCard}>
              {searchedCustomers.slice(0, 20).map((c) => (
                <ListRow
                  key={c.id}
                  title={c.name}
                  subtitle={c.phone}
                  right={<MoneyText paise={c.balancePaise} kind="balance" size="md" />}
                  onPress={() => selectCustomer(c.id)}
                />
              ))}
            </Card>
          )}
        </View>
      )}

      {selectedCustomer && !pickingCustomer ? (
        <View style={styles.formSection}>
          <AmountInput
            label={t('payment.amount', 'Amount')}
            valuePaise={amountPaise}
            onChangePaise={handleAmountChange}
            error={amountError}
            autoFocus
          />

          <View style={styles.chipsWrap}>
            {selectedCustomer.balancePaise > 0 ? (
              <Chip
                label={t('payment.fullDue', 'Full due')}
                selected={amountPaise === selectedCustomer.balancePaise}
                onPress={() => handleAmountChange(selectedCustomer.balancePaise)}
              />
            ) : null}
            {QUICK_AMOUNTS.map((paise) => (
              <Chip
                key={paise}
                label={formatPaise(paise).replace('.00', '')}
                selected={amountPaise === paise}
                onPress={() => handleAmountChange(paise)}
              />
            ))}
          </View>

          <View style={styles.fieldWrap}>
            <Text style={styles.groupLabel}>{t('payment.method', 'Payment method')}</Text>
            <Segmented<PayMethod>
              value={method}
              onChange={setMethod}
              options={[
                { value: 'cash', label: t('payment.methodCash', 'Cash') },
                { value: 'upi', label: t('payment.methodUpi', 'UPI') },
                { value: 'other', label: t('payment.methodOther', 'Other') },
              ]}
            />
          </View>

          <TextField
            label={t('payment.note', 'Note (optional)')}
            value={note}
            onChangeText={setNote}
            placeholder={t('payment.notePlaceholder', 'Receipt or reference note')}
            maxLength={LIMITS.noteMax}
          />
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
  chipsGroup: { gap: spacing.xs },
  groupLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  listCard: { padding: 0, overflow: 'hidden' },
  formSection: { gap: spacing.md },
  fieldWrap: { gap: spacing.xs },
});
