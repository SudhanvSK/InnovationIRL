import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { formatDateTime, maskPhone } from '@khata/core';
import { EntryRow } from '@/components/EntryRow';
import {
  Avatar,
  Badge,
  Card,
  ConfirmDialog,
  EmptyState,
  ListRow,
  MoneyText,
  Screen,
  SectionHeader,
  showToast,
} from '@/components/ui';
import { useAudit, useCustomer, useCustomerEntries } from '@/data';
import { setCustomerArchived } from '@/domain';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export default function CustomerDetailScreen() {
  const t = useT();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const customer = useCustomer(id);
  const entries = useCustomerEntries(id);
  const audit = useAudit({ customerId: id, limit: 30 });

  const [showPhone, setShowPhone] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);

  if (!customer) {
    return (
      <Screen title={t('customer.title', 'Customer')}>
        <EmptyState
          icon="account-group"
          title={t('customers.notFound', 'Customer not found')}
          actionLabel={t('common.back', 'Back')}
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const balanceLabel =
    customer.balancePaise > 0
      ? t('customers.due', 'Due')
      : customer.balancePaise < 0
        ? t('customers.advance', 'Advance')
        : t('customers.settled', 'Settled');

  const balanceToneColor =
    customer.balancePaise > 0
      ? colors.danger
      : customer.balancePaise < 0
        ? colors.success
        : colors.muted;

  const runArchiveToggle = (archived: boolean) => {
    const res = setCustomerArchived(customer.id, archived);
    if (res.ok) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      showToast(
        archived
          ? t('customers.archivedToast', 'Customer archived')
          : t('customers.unarchivedToast', 'Customer unarchived'),
        'success',
      );
      return;
    }
    if (res.error.code === 'HAS_BALANCE') {
      showToast(t('customers.archiveBalanceError', 'Clear the balance before archiving'), 'error');
      return;
    }
    showToast(res.error.message, 'error');
  };

  return (
    <Screen
      title={customer.name}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('customers.menu', 'Customer options')}
          hitSlop={12}
          onPress={() => setMenuOpen(true)}
          style={({ pressed }) => [styles.menuTrigger, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons
            name="dots-vertical"
            size={26}
            color={colors.text}
            accessibilityLabel={t('customers.menu', 'Customer options')}
          />
        </Pressable>
      }
    >
      <Card style={styles.headerCard}>
        <View style={styles.profileRow}>
          <Avatar name={customer.name} size={56} />
          <View style={styles.profileMeta}>
            <Text style={styles.name}>{customer.name}</Text>
            {customer.phone ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  showPhone
                    ? t('customers.hidePhone', 'Hide phone number')
                    : t('customers.showPhone', 'Show phone number')
                }
                hitSlop={8}
                onPress={() => setShowPhone((v) => !v)}
                style={styles.phoneRow}
              >
                <Text style={styles.phoneText}>
                  {showPhone ? customer.phone : maskPhone(customer.phone)}
                </Text>
                <MaterialCommunityIcons
                  name={showPhone ? 'eye-off' : 'eye'}
                  size={20}
                  color={colors.primary}
                  accessibilityLabel={
                    showPhone
                      ? t('customers.hidePhone', 'Hide phone number')
                      : t('customers.showPhone', 'Show phone number')
                  }
                />
              </Pressable>
            ) : null}
            {customer.archived || customer.mergedIntoId || customer.overLimit || customer.hasOpenConflict ? (
              <View style={styles.badges}>
                {customer.archived ? (
                  <Badge label={t('customers.archivedBadge', 'Archived')} tone="neutral" />
                ) : null}
                {customer.mergedIntoId ? (
                  <Badge label={t('customers.mergedBadge', 'Merged')} tone="info" />
                ) : null}
                {customer.overLimit ? (
                  <Badge label={t('customers.overLimitBadge', 'Over limit')} tone="warning" />
                ) : null}
                {customer.hasOpenConflict ? (
                  <Badge label={t('customers.conflictBadge', 'Conflict')} tone="danger" />
                ) : null}
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.balanceBox}>
          <Text style={[styles.balanceLabel, { color: balanceToneColor }]}>{balanceLabel}</Text>
          <MoneyText paise={customer.balancePaise} kind="balance" size="huge" />
        </View>
      </Card>

      <View style={styles.actionsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('customers.actionSale', 'Sale')}
          onPress={() => router.push(routes.newSale(customer.id))}
          style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons
            name="cart-plus"
            size={24}
            color={colors.primary}
            accessibilityLabel={t('customers.actionSale', 'Sale')}
          />
          <Text style={styles.actionLabel} numberOfLines={2}>
            {t('customers.actionSale', 'Sale')}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('customers.actionPayment', 'Payment')}
          onPress={() => router.push(routes.newPayment(customer.id))}
          style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons
            name="cash-plus"
            size={24}
            color={colors.primary}
            accessibilityLabel={t('customers.actionPayment', 'Payment')}
          />
          <Text style={styles.actionLabel} numberOfLines={2}>
            {t('customers.actionPayment', 'Payment')}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('customers.actionRemind', 'Remind')}
          onPress={() => router.push(routes.reminder(customer.id))}
          style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons
            name="bell-ring"
            size={24}
            color={colors.primary}
            accessibilityLabel={t('customers.actionRemind', 'Remind')}
          />
          <Text style={styles.actionLabel} numberOfLines={2}>
            {t('customers.actionRemind', 'Remind')}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('customers.actionAdjust', 'Adjust')}
          onPress={() => router.push(routes.adjust(customer.id))}
          style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons
            name="scale-balance"
            size={24}
            color={colors.primary}
            accessibilityLabel={t('customers.actionAdjust', 'Adjust')}
          />
          <Text style={styles.actionLabel} numberOfLines={2}>
            {t('customers.actionAdjust', 'Adjust')}
          </Text>
        </Pressable>
      </View>

      <SectionHeader title={t('customers.entries', 'Entries')} />
      {entries.length === 0 ? (
        <Card>
          <EmptyState
            icon="history"
            title={t('customers.noEntries', 'No entries yet')}
            message={t('customers.noEntriesMsg', 'Sales, payments, and adjustments appear here.')}
          />
        </Card>
      ) : (
        <View style={styles.listCard}>
          {entries.map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              onPress={() => router.push(routes.entry(entry.id))}
            />
          ))}
        </View>
      )}

      <Card style={styles.historyCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('customers.history', 'History')}
          accessibilityState={{ expanded: historyOpen }}
          onPress={() => setHistoryOpen((v) => !v)}
          style={styles.historyHeader}
        >
          <Text style={styles.historyTitle}>
            {`${t('customers.history', 'History')} (${audit.length})`}
          </Text>
          <MaterialCommunityIcons
            name={historyOpen ? 'chevron-up' : 'chevron-down'}
            size={24}
            color={colors.muted}
            accessibilityLabel={t('customers.history', 'History')}
          />
        </Pressable>

        {historyOpen ? (
          audit.length === 0 ? (
            <Text style={styles.emptyHistory}>{t('customers.noHistory', 'No history yet')}</Text>
          ) : (
            <View style={styles.auditList}>
              {audit.map((item) => (
                <View key={item.id} style={styles.auditRow}>
                  <Text style={styles.auditSummary}>{item.summary}</Text>
                  <Text style={styles.auditMeta}>
                    {`${formatDateTime(item.at)} · ${item.deviceName}`}
                  </Text>
                </View>
              ))}
            </View>
          )
        ) : null}
      </Card>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)}>
          <View style={styles.menuSheet}>
            <ListRow
              icon="pencil"
              title={t('common.edit', 'Edit')}
              onPress={() => {
                setMenuOpen(false);
                router.push(routes.customerEdit(customer.id));
              }}
            />
            <ListRow
              icon={customer.archived ? 'account-plus' : 'close'}
              title={
                customer.archived
                  ? t('customers.unarchive', 'Unarchive')
                  : t('customers.archive', 'Archive')
              }
              onPress={() => {
                setMenuOpen(false);
                if (customer.archived) {
                  runArchiveToggle(false);
                } else {
                  setArchiveConfirmOpen(true);
                }
              }}
            />
            <ListRow
              icon="close"
              title={t('common.cancel', 'Cancel')}
              chevron={false}
              onPress={() => setMenuOpen(false)}
            />
          </View>
        </Pressable>
      </Modal>

      <ConfirmDialog
        visible={archiveConfirmOpen}
        title={t('customers.archive', 'Archive')}
        message={t('customers.archiveConfirm', 'Archive this customer? You can unarchive later.')}
        confirmLabel={t('customers.archive', 'Archive')}
        tone="danger"
        onConfirm={() => {
          setArchiveConfirmOpen(false);
          runArchiveToggle(true);
        }}
        onCancel={() => setArchiveConfirmOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  menuTrigger: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
  headerCard: { gap: spacing.md },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  profileMeta: { flex: 1, gap: spacing.xs },
  name: { fontSize: fontSize.xl, fontWeight: '700', color: colors.text },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start' },
  phoneText: { fontSize: fontSize.md, color: colors.primary, fontWeight: '600' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  divider: { height: 1, backgroundColor: colors.border },
  balanceBox: { alignItems: 'flex-start', gap: spacing.xs },
  balanceLabel: { fontSize: fontSize.md, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', gap: spacing.sm },
  actionBtn: {
    flex: 1,
    minHeight: minTouch + 8,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  actionLabel: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, textAlign: 'center' },
  listCard: {
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  historyCard: { gap: spacing.sm },
  historyHeader: {
    minHeight: minTouch - 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  historyTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  emptyHistory: { fontSize: fontSize.md, color: colors.muted },
  auditList: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm },
  auditRow: { gap: 2 },
  auditSummary: { fontSize: fontSize.md, color: colors.text },
  auditMeta: { fontSize: fontSize.sm, color: colors.muted },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: 'rgba(17, 24, 39, 0.5)',
  },
  menuSheet: {
    backgroundColor: colors.card,
    borderRadius: radius,
    overflow: 'hidden',
  },
});
