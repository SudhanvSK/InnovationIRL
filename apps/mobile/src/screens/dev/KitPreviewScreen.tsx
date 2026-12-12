import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { SyncStatus } from '@khata/core';
import {
  AmountInput,
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Fab,
  KeyValueRow,
  ListRow,
  MoneyText,
  QtyInput,
  QtyStepper,
  Screen,
  SearchBar,
  SectionHeader,
  Segmented,
  showToast,
  SyncChip,
  TextField,
} from '@/components/ui';
import { useT } from '@/i18n';
import { spacing } from '@/theme';

const SYNC_STATUSES: SyncStatus[] = [
  'offline',
  'syncing',
  'verified',
  'idle',
  'mismatch',
  'error',
  'unregistered',
];

export default function KitPreviewScreen() {
  const t = useT();
  const [name, setName] = useState('Ramesh Kirana');
  const [amountPaise, setAmountPaise] = useState<number | null>(12550);
  const [qtyMilli, setQtyMilli] = useState<number | null>(1500);
  const [stepperQty, setStepperQty] = useState(2000);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'recent' | 'due' | 'name'>('recent');
  const [chipSelected, setChipSelected] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <Screen title={t('kit.title', 'UI kit')} scroll={false}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SectionHeader title={t('kit.buttons', 'Buttons & Toast')} />
        <View style={styles.col}>
          <Button
            label={t('kit.primaryBtn', 'Primary button')}
            icon="check"
            onPress={() => showToast(t('kit.primaryToast', 'Primary pressed'), 'success')}
          />
          <Button
            label={t('kit.secondaryBtn', 'Secondary button')}
            variant="secondary"
            onPress={() => showToast(t('kit.secondaryToast', 'Secondary pressed'), 'info')}
          />
          <Button
            label={t('kit.dangerBtn', 'Danger button')}
            variant="danger"
            icon="delete"
            onPress={() => setDialogOpen(true)}
          />
          <Button label={t('kit.loadingBtn', 'Loading button')} loading onPress={() => undefined} />
        </View>

        <SectionHeader title={t('kit.money', 'MoneyText & KeyValueRow')} />
        <Card>
          <KeyValueRow label={t('kit.plainAmount', 'Plain amount')} value={<MoneyText paise={123456} />} />
          <KeyValueRow
            label={t('kit.customerDue', 'Customer due')}
            value={<MoneyText paise={45000} kind="balance" size="lg" />}
          />
          <KeyValueRow
            label={t('kit.customerAdvance', 'Customer advance')}
            value={<MoneyText paise={-15000} kind="balance" size="lg" />}
          />
          <KeyValueRow label={t('kit.settled', 'Settled')} value={<MoneyText paise={0} kind="balance" />} />
        </Card>

        <SectionHeader title={t('kit.inputs', 'Inputs')} />
        <TextField
          label={t('kit.customerName', 'Customer name')}
          value={name}
          onChangeText={setName}
          placeholder={t('kit.enterName', 'Enter name')}
        />
        <AmountInput
          label={t('kit.amount', 'Amount')}
          valuePaise={amountPaise}
          onChangePaise={setAmountPaise}
        />
        <QtyInput
          label={t('kit.riceWeight', 'Rice weight')}
          qtyMilli={qtyMilli}
          unit="kg"
          onChangeQty={setQtyMilli}
        />
        <SectionHeader
          title={t('kit.qtyStepper', 'QtyStepper')}
          right={<QtyStepper qtyMilli={stepperQty} unit="kg" onChange={setStepperQty} />}
        />

        <SectionHeader title={t('kit.filters', 'SearchBar, Segmented, Chips')} />
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder={t('kit.searchPlaceholder', 'Search customers or items')}
        />
        <Segmented
          options={[
            { value: 'recent', label: t('kit.sortRecent', 'Recent') },
            { value: 'due', label: t('kit.sortDue', 'Due') },
            { value: 'name', label: t('kit.sortName', 'Name') },
          ]}
          value={sort}
          onChange={setSort}
        />
        <View style={styles.rowWrap}>
          <Chip
            label={t('kit.lowStockOnly', 'Low stock only')}
            selected={chipSelected}
            icon="alert"
            onPress={() => setChipSelected((v) => !v)}
          />
          <Chip
            label={t('kit.upi', 'UPI')}
            onPress={() => showToast(t('kit.upiToast', 'UPI chip tapped'), 'info')}
          />
        </View>

        <SectionHeader title={t('kit.badgesAvatars', 'Badges & Avatars')} />
        <View style={styles.rowWrap}>
          <Badge label={t('kit.badgeNeutral', 'Neutral')} tone="neutral" />
          <Badge label={t('kit.badgeSynced', 'Synced')} tone="success" />
          <Badge label={t('kit.badgeOverLimit', 'Over limit')} tone="warning" />
          <Badge label={t('kit.badgeConflict', 'Conflict')} tone="danger" />
          <Badge label={t('kit.badgeInfo', 'Info')} tone="info" />
        </View>
        <View style={styles.rowWrap}>
          <Avatar name="Ramesh Shetty" />
          <Avatar name="Anitha" />
          <Avatar name="Basavaraj Patil" />
          <Avatar name="Walk-in" />
          <Avatar name="Meena Stores" />
          <Avatar name="Suresh" />
        </View>

        <SectionHeader title={t('kit.syncChip', 'SyncChip')} />
        <View style={styles.rowWrap}>
          {SYNC_STATUSES.map((status) => (
            <SyncChip
              key={status}
              status={status}
              pendingCount={3}
              onPress={() => showToast(t('kit.syncToast', 'Sync: {status}', { status }), 'info')}
            />
          ))}
        </View>

        <SectionHeader title={t('kit.errorBanner', 'ErrorBanner')} />
        <ErrorBanner
          tone="warning"
          message={t('kit.bannerLowStock', '2 items low on stock')}
          onPress={() => showToast(t('kit.warningToast', 'Warning banner tapped'), 'info')}
        />
        <ErrorBanner
          tone="danger"
          message={t('kit.bannerConflict', '1 conflict needs review')}
          onPress={() => showToast(t('kit.dangerToast', 'Danger banner tapped'), 'error')}
        />
        <ErrorBanner tone="info" message={t('kit.bannerPending', '3 changes waiting to sync')} />

        <SectionHeader title={t('kit.listCard', 'ListRow & Card')} />
        <Card onPress={() => showToast(t('kit.cardToast', 'Card pressed'), 'info')}>
          <KeyValueRow label={t('kit.tappableCard', 'Tappable Card')} value={t('kit.tapMe', 'Tap me')} />
        </Card>
        <View style={styles.listBox}>
          <ListRow
            icon="account-group"
            title="Suresh Kumar"
            subtitle={t('kit.sampleSubtitle', 'Last: Today 10:30 AM')}
            right={<MoneyText paise={25000} kind="balance" size="lg" />}
            onPress={() => showToast(t('kit.rowToast', 'Row pressed'), 'info')}
          />
        </View>

        <SectionHeader title={t('kit.emptyState', 'EmptyState')} />
        <Card>
          <EmptyState
            icon="package-variant"
            title={t('kit.emptyTitle', 'No products yet')}
            message={t('kit.emptyMessage', 'Add your first item to track stock and make fast sales.')}
            actionLabel={t('kit.emptyAction', 'Add sample item')}
            onAction={() => showToast(t('kit.emptyToast', 'EmptyState action tapped'), 'success')}
          />
        </Card>
      </ScrollView>

      <Fab
        icon="plus"
        label={t('kit.fabNew', 'New')}
        onPress={() => showToast(t('kit.fabToast', 'FAB pressed'), 'info')}
      />

      <ConfirmDialog
        visible={dialogOpen}
        title={t('kit.confirmTitle', 'Void this entry?')}
        message={t('kit.confirmMessage', 'This marks the entry as voided in the ledger.')}
        confirmLabel={t('kit.confirmVoid', 'Void')}
        tone="danger"
        onConfirm={() => {
          setDialogOpen(false);
          showToast(t('kit.confirmedToast', 'Confirmed'), 'success');
        }}
        onCancel={() => setDialogOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 104, gap: spacing.md },
  col: { gap: spacing.sm },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  listBox: { marginHorizontal: -spacing.lg },
});
