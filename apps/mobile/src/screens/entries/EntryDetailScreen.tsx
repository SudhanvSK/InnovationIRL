import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  LIMITS,
  formatDateTime,
  formatPaise,
  formatQty,
  type EntryKind,
  type EntryStatus,
  type PayMethod,
} from '@khata/core';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  KeyValueRow,
  MoneyText,
  Screen,
  SectionHeader,
  TextField,
  showToast,
  type BadgeTone,
} from '@/components/ui';
import { useEntry } from '@/data';
import { voidEntry } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, radius, spacing } from '@/theme';

function getKindTitle(kind: EntryKind, t: ReturnType<typeof useT>): string {
  switch (kind) {
    case 'sale':
      return t('entry.saleTitle', 'Credit sale');
    case 'payment':
      return t('entry.paymentTitle', 'Payment');
    case 'adjustment':
      return t('entry.adjustmentTitle', 'Balance adjustment');
  }
}

function getStatusMeta(
  status: EntryStatus,
  t: ReturnType<typeof useT>,
): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'active':
      return { label: t('entry.activeBadge', 'Active'), tone: 'success' };
    case 'voided':
      return { label: t('entry.voidedBadge', 'Voided'), tone: 'danger' };
    case 'superseded':
      return { label: t('entry.correctedBadge', 'Corrected'), tone: 'neutral' };
    case 'conflict_voided':
    case 'conflict_superseded':
      return { label: t('entry.conflictBadge', 'Conflict'), tone: 'danger' };
  }
}

function getMethodLabel(method: PayMethod, t: ReturnType<typeof useT>): string {
  switch (method) {
    case 'cash':
      return t('payment.methodCash', 'Cash');
    case 'upi':
      return t('payment.methodUpi', 'UPI');
    case 'other':
      return t('payment.methodOther', 'Other');
  }
}

export default function EntryDetailScreen() {
  const t = useT();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const entry = useEntry(id);

  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  if (!entry) {
    return (
      <Screen title={t('entry.title', 'Entry')}>
        <EmptyState
          icon="history"
          title={t('entry.notFound', 'Entry not found')}
          actionLabel={t('common.back', 'Back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const kindTitle = getKindTitle(entry.kind, t);
  const statusMeta = getStatusMeta(entry.status, t);
  const isVoided = entry.status === 'voided' || entry.status === 'conflict_voided';
  const displayAmount = entry.kind === 'payment' ? Math.abs(entry.amountPaise) : entry.amountPaise;

  const voidChips = [
    t('entry.voidMistake', 'Entered by mistake'),
    t('entry.voidReturned', 'Customer returned items'),
    t('entry.voidDuplicate', 'Duplicate'),
  ];

  const handleVoidConfirm = () => {
    const trimmed = voidReason.trim();
    if (!trimmed) {
      setVoidError(t('entry.reasonRequired', 'Enter a reason'));
      return;
    }
    setVoidError(null);
    setVoiding(true);
    try {
      const res = voidEntry({ entryId: entry.id, reason: trimmed });
      if (res.ok) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        showToast(t('entry.voidedToast', 'Entry voided'), 'success');
        setVoidOpen(false);
        router.back();
        return;
      }
      showToast(res.error.message, 'error');
    } finally {
      setVoiding(false);
    }
  };

  const footer =
    entry.canCorrect || entry.canVoid ? (
      <View style={styles.footerRow}>
        {entry.canCorrect ? (
          <View style={styles.footerBtn}>
            <Button
              label={t('entry.correct', 'Correct')}
              variant="secondary"
              icon="pencil"
              onPress={() => router.push(routes.correctEntry(entry.id))}
            />
          </View>
        ) : null}
        {entry.canVoid ? (
          <View style={styles.footerBtn}>
            <Button
              label={t('entry.void', 'Void')}
              variant="danger"
              icon="delete"
              onPress={() => {
                setVoidReason('');
                setVoidError(null);
                setVoidOpen(true);
              }}
            />
          </View>
        ) : null}
      </View>
    ) : undefined;

  return (
    <Screen title={kindTitle} footer={footer}>
      <Card style={styles.card}>
        <View style={styles.topRow}>
          <Text style={styles.kindText}>{kindTitle}</Text>
          <Badge label={statusMeta.label} tone={statusMeta.tone} />
        </View>

        {isVoided ? (
          <Text style={styles.strikethrough}>{formatPaise(displayAmount)}</Text>
        ) : (
          <MoneyText paise={displayAmount} size="huge" />
        )}

        <View style={styles.divider} />

        <KeyValueRow
          label={t('customer.title', 'Customer')}
          value={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={entry.customerName}
              hitSlop={8}
              onPress={() => router.push(routes.customer(entry.customerId))}
              style={styles.customerLink}
            >
              <Text style={styles.customerLinkText}>{entry.customerName}</Text>
              <MaterialCommunityIcons
                name="chevron-right"
                size={18}
                color={colors.primary}
                accessibilityLabel={entry.customerName}
              />
            </Pressable>
          }
        />
        <KeyValueRow label={t('entry.when', 'Date')} value={formatDateTime(entry.at)} />
        <KeyValueRow label={t('entry.device', 'Device')} value={entry.deviceName} />
        {entry.method ? (
          <KeyValueRow
            label={t('entry.method', 'Method')}
            value={getMethodLabel(entry.method, t)}
          />
        ) : null}
        {entry.note ? <KeyValueRow label={t('common.note', 'Note')} value={entry.note} /> : null}
        {entry.reason ? (
          <KeyValueRow label={t('common.reason', 'Reason')} value={entry.reason} />
        ) : null}
      </Card>

      {entry.lines.length > 0 ? (
        <>
          <SectionHeader title={t('entry.items', 'Items')} />
          <Card style={styles.linesCard}>
            {entry.lines.map((line, index) => (
              <View
                key={`${line.productId}-${index}`}
                style={[styles.lineRow, index > 0 && styles.lineDivider]}
              >
                <View style={styles.lineLeft}>
                  <Text style={styles.lineName}>{line.name}</Text>
                  <Text style={styles.lineMeta}>
                    {`${formatQty(line.qtyMilli, line.unit)} × ${formatPaise(line.unitPricePaise)}`}
                  </Text>
                </View>
                <MoneyText paise={line.lineTotalPaise} size="md" />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {entry.history.length > 0 ? (
        <>
          <SectionHeader title={t('entry.versions', 'Versions')} />
          <Card style={styles.linesCard}>
            {entry.history.map((item, index) => {
              const meta = getStatusMeta(item.status, t);
              const itemAmt =
                item.kind === 'payment' ? Math.abs(item.amountPaise) : item.amountPaise;
              const isCurrent = item.id === entry.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole={isCurrent ? undefined : 'button'}
                  disabled={isCurrent}
                  onPress={() => router.push(routes.entry(item.id))}
                  style={({ pressed }) => [
                    styles.versionRow,
                    index > 0 && styles.lineDivider,
                    pressed && !isCurrent && styles.pressed,
                  ]}
                >
                  <View style={styles.versionLeft}>
                    <Text style={styles.versionTime}>{formatDateTime(item.at)}</Text>
                    <Text style={styles.versionMeta}>
                      {`${item.deviceName} · ${formatPaise(itemAmt)}`}
                    </Text>
                  </View>
                  <Badge label={meta.label} tone={meta.tone} />
                </Pressable>
              );
            })}
          </Card>
        </>
      ) : null}

      <Modal
        visible={voidOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setVoidOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.backdrop}
        >
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>{t('entry.voidConfirmTitle', 'Void entry')}</Text>
            <View style={styles.chipsWrap}>
              {voidChips.map((chip) => (
                <Chip
                  key={chip}
                  label={chip}
                  selected={voidReason === chip}
                  onPress={() => {
                    setVoidReason(chip);
                    if (voidError) setVoidError(null);
                  }}
                />
              ))}
            </View>
            <TextField
              label={t('common.reason', 'Reason')}
              value={voidReason}
              onChangeText={(s) => {
                setVoidReason(s);
                if (voidError) setVoidError(null);
              }}
              placeholder={t('entry.reasonPlaceholder', 'Why are you voiding this entry?')}
              maxLength={LIMITS.noteMax}
              error={voidError}
            />
            <View style={styles.dialogActions}>
              <View style={styles.dialogBtn}>
                <Button
                  label={t('common.cancel', 'Cancel')}
                  variant="secondary"
                  disabled={voiding}
                  onPress={() => setVoidOpen(false)}
                />
              </View>
              <View style={styles.dialogBtn}>
                <Button
                  label={t('entry.void', 'Void')}
                  variant="danger"
                  loading={voiding}
                  onPress={handleVoidConfirm}
                />
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  kindText: { fontSize: fontSize.md, fontWeight: '700', color: colors.muted },
  strikethrough: {
    fontSize: fontSize.huge,
    fontWeight: '700',
    color: colors.muted,
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  customerLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  customerLinkText: { fontSize: fontSize.md, fontWeight: '700', color: colors.primary },
  linesCard: { padding: 0, overflow: 'hidden' },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    gap: spacing.md,
  },
  lineDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  lineLeft: { flex: 1, gap: 2 },
  lineName: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  lineMeta: { fontSize: fontSize.sm, color: colors.muted },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    gap: spacing.sm,
  },
  pressed: { backgroundColor: colors.bg },
  versionLeft: { flex: 1, gap: 2 },
  versionTime: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  versionMeta: { fontSize: fontSize.sm, color: colors.muted },
  footerRow: { flexDirection: 'row', gap: spacing.md },
  footerBtn: { flex: 1 },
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
  dialogTitle: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dialogActions: { flexDirection: 'row', gap: spacing.md },
  dialogBtn: { flex: 1 },
});
