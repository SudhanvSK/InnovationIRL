import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { LIMITS, lineTotalOf, type PayMethod } from '@khata/core';
import { SaleCartEditor, type CartLine } from '@/components/SaleCartEditor';
import {
  AmountInput,
  Button,
  Card,
  Chip,
  EmptyState,
  MoneyText,
  Screen,
  SectionHeader,
  Segmented,
  TextField,
  showToast,
} from '@/components/ui';
import { useEntry } from '@/data';
import { correctEntry } from '@/domain';
import { useT } from '@/i18n';
import { colors, fontSize, spacing } from '@/theme';

export default function CorrectEntryScreen() {
  const t = useT();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const entry = useEntry(id);

  const [lines, setLines] = useState<CartLine[]>(() =>
    entry?.lines.map((l) => ({
      productId: l.productId,
      name: l.name,
      unit: l.unit,
      qtyMilli: l.qtyMilli,
      unitPricePaise: l.unitPricePaise,
    })) ?? [],
  );
  const [amountPaise, setAmountPaise] = useState<number | null>(() =>
    entry && entry.kind === 'payment' ? Math.abs(entry.amountPaise) : null,
  );
  const [method, setMethod] = useState<PayMethod>(() => entry?.method ?? 'cash');
  const [note, setNote] = useState(() => entry?.note ?? '');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const syncedIdRef = useRef<string | null>(entry?.id ?? null);
  useEffect(() => {
    if (entry && syncedIdRef.current !== entry.id) {
      syncedIdRef.current = entry.id;
      setLines(
        entry.lines.map((l) => ({
          productId: l.productId,
          name: l.name,
          unit: l.unit,
          qtyMilli: l.qtyMilli,
          unitPricePaise: l.unitPricePaise,
        })),
      );
      setAmountPaise(entry.kind === 'payment' ? Math.abs(entry.amountPaise) : null);
      setMethod(entry.method ?? 'cash');
      setNote(entry.note ?? '');
    }
  }, [entry]);

  if (!entry) {
    return (
      <Screen title={t('entry.correctTitle', 'Correct entry')}>
        <EmptyState
          icon="history"
          title={t('entry.notFound', 'Entry not found')}
          actionLabel={t('common.back', 'Back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  if (entry.kind === 'adjustment' || !entry.canCorrect) {
    return (
      <Screen title={t('entry.correctTitle', 'Correct entry')}>
        <EmptyState
          icon="alert-circle"
          title={t('entry.cannotCorrect', 'This entry cannot be corrected')}
          actionLabel={t('common.back', 'Back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const reasonChips = [
    t('entry.correctQtyWrong', 'Wrong quantity'),
    t('entry.correctPriceWrong', 'Wrong price'),
    t('entry.correctAmountWrong', 'Wrong amount'),
  ];

  const saleTotalPaise = lines.reduce(
    (sum, l) => sum + lineTotalOf(l.qtyMilli, l.unitPricePaise),
    0,
  );

  const handleSave = () => {
    setReasonError(null);
    setAmountError(null);

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setReasonError(t('entry.reasonRequired', 'Enter a reason'));
      return;
    }

    const trimmedNote = note.trim() || null;

    if (entry.kind === 'sale') {
      if (lines.length === 0) {
        showToast(t('sale.cartEmpty', 'Cart is empty'), 'error');
        return;
      }
      setSaving(true);
      try {
        const res = correctEntry({
          entryId: entry.id,
          reason: trimmedReason,
          sale: {
            lines: lines.map((l) => ({
              productId: l.productId,
              qtyMilli: l.qtyMilli,
              unitPricePaise: l.unitPricePaise,
            })),
            note: trimmedNote,
          },
        });
        if (res.ok) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          showToast(t('entry.correctedToast', 'Corrected'), 'success');
          router.back();
          return;
        }
        showToast(res.error.message, 'error');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (amountPaise === null || amountPaise <= 0 || amountPaise > LIMITS.maxAmountPaise) {
      setAmountError(t('common.invalidAmount', 'Enter a valid amount'));
      return;
    }

    setSaving(true);
    try {
      const res = correctEntry({
        entryId: entry.id,
        reason: trimmedReason,
        payment: {
          amountPaise,
          method,
          note: trimmedNote,
        },
      });
      if (res.ok) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        showToast(t('entry.correctedToast', 'Corrected'), 'success');
        router.back();
        return;
      }
      showToast(res.error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const footer = (
    <View style={styles.footer}>
      {entry.kind === 'sale' ? (
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>{t('common.total', 'Total')}</Text>
          <MoneyText paise={saleTotalPaise} size="xl" />
        </View>
      ) : null}
      <Button
        label={t('entry.correctSave', 'Save correction')}
        icon="check"
        loading={saving}
        onPress={handleSave}
      />
    </View>
  );

  return (
    <Screen title={t('entry.correctTitle', 'Correct entry')} scroll={false} footer={footer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {entry.kind === 'sale' ? (
            <SaleCartEditor lines={lines} onChange={setLines} />
          ) : (
            <Card style={styles.card}>
              <AmountInput
                label={t('common.amount', 'Amount')}
                valuePaise={amountPaise}
                onChangePaise={(p) => {
                  setAmountPaise(p);
                  if (amountError) setAmountError(null);
                }}
                error={amountError}
                autoFocus
              />
              <Segmented
                options={[
                  { value: 'cash', label: t('payment.methodCash', 'Cash') },
                  { value: 'upi', label: t('payment.methodUpi', 'UPI') },
                  { value: 'other', label: t('payment.methodOther', 'Other') },
                ]}
                value={method}
                onChange={setMethod}
              />
            </Card>
          )}

          <Card style={styles.card}>
            <SectionHeader title={t('common.reason', 'Reason')} />
            <View style={styles.chipsWrap}>
              {reasonChips.map((chip) => (
                <Chip
                  key={chip}
                  label={chip}
                  selected={reason === chip}
                  onPress={() => {
                    setReason(chip);
                    if (reasonError) setReasonError(null);
                  }}
                />
              ))}
            </View>
            <TextField
              label={t('common.reason', 'Reason')}
              value={reason}
              onChangeText={(s) => {
                setReason(s);
                if (reasonError) setReasonError(null);
              }}
              placeholder={t('entry.reasonPlaceholder', 'What changed?')}
              maxLength={LIMITS.noteMax}
              error={reasonError}
            />
            <TextField
              label={t('common.note', 'Note')}
              value={note}
              onChangeText={setNote}
              placeholder={t('customers.notePlaceholder', 'Optional note')}
              maxLength={LIMITS.noteMax}
              multiline
            />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  card: { gap: spacing.md },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  footer: { gap: spacing.sm },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
});
