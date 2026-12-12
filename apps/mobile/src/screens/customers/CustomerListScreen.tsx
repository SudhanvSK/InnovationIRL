import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { formatDateTime, maskPhone, type CustomerListItem } from '@khata/core';
import {
  Avatar,
  Badge,
  EmptyState,
  Fab,
  MoneyText,
  Screen,
  SearchBar,
  Segmented,
} from '@/components/ui';
import { useCustomers } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, minTouch, spacing } from '@/theme';

type SortOption = 'recent' | 'balance' | 'name';

export default function CustomerListScreen() {
  const t = useT();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortOption>('recent');
  const [includeArchived, setIncludeArchived] = useState(false);

  const customers = useCustomers({ search, sort, includeArchived });

  const renderItem = ({ item }: { item: CustomerListItem }) => {
    const balanceLabel =
      item.balancePaise > 0
        ? t('customers.due', 'Due')
        : item.balancePaise < 0
          ? t('customers.advance', 'Advance')
          : t('customers.settled', 'Settled');

    const subtitle = item.lastActivityAt
      ? t('customers.lastActivity', 'Last: {when}', { when: formatDateTime(item.lastActivityAt) })
      : item.phone
        ? maskPhone(item.phone)
        : null;

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${balanceLabel}`}
        onPress={() => router.push(routes.customer(item.id))}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Avatar name={item.name} size={44} />
        <View style={styles.middle}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
          {item.overLimit || item.hasOpenConflict || item.archived ? (
            <View style={styles.badges}>
              {item.overLimit ? (
                <Badge label={t('customers.overLimitBadge', 'Over limit')} tone="warning" />
              ) : null}
              {item.hasOpenConflict ? (
                <Badge label={t('customers.conflictBadge', 'Conflict')} tone="danger" />
              ) : null}
              {item.archived ? (
                <Badge label={t('customers.archivedBadge', 'Archived')} tone="neutral" />
              ) : null}
            </View>
          ) : null}
        </View>
        <View style={styles.right}>
          <MoneyText paise={item.balancePaise} kind="balance" size="lg" />
          <Text style={styles.balanceLabel}>{balanceLabel}</Text>
        </View>
        <MaterialCommunityIcons
          name="chevron-right"
          size={22}
          color={colors.muted}
          accessibilityLabel={item.name}
        />
      </Pressable>
    );
  };

  return (
    <Screen title={t('customers.title', 'Customers')} back={false} scroll={false}>
      <View style={styles.controls}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder={t('customers.search', 'Search name or phone')}
        />
        <Segmented
          options={[
            { value: 'recent', label: t('customers.sortRecent', 'Recent') },
            { value: 'balance', label: t('customers.sortDue', 'Due') },
            { value: 'name', label: t('customers.sortName', 'Name') },
          ]}
          value={sort}
          onChange={setSort}
        />
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>{t('customers.showArchived', 'Show archived')}</Text>
          <Switch
            value={includeArchived}
            onValueChange={setIncludeArchived}
            trackColor={{ false: colors.border, true: colors.primary }}
            accessibilityLabel={t('customers.showArchived', 'Show archived')}
          />
        </View>
      </View>

      <FlatList
        data={customers}
        keyExtractor={(c) => c.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            icon="account-group"
            title={
              search
                ? t('customers.noMatch', 'No customer matches "{q}"', { q: search })
                : t('customers.empty', 'No customers yet. Add your first customer.')
            }
            actionLabel={search ? undefined : t('customers.add', 'Add customer')}
            onAction={search ? undefined : () => router.push(routes.newCustomer())}
          />
        }
      />

      <Fab
        icon="account-plus"
        label={t('customers.add', 'Add customer')}
        onPress={() => router.push(routes.newCustomer())}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  controls: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  switchLabel: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  listContent: { paddingBottom: 104, flexGrow: 1 },
  row: {
    minHeight: minTouch + 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
  },
  pressed: { backgroundColor: colors.bg },
  middle: { flex: 1, gap: 2 },
  name: { fontSize: fontSize.lg, fontWeight: '600', color: colors.text },
  subtitle: { fontSize: fontSize.sm, color: colors.muted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  right: { alignItems: 'flex-end' },
  balanceLabel: { fontSize: fontSize.sm, color: colors.muted },
});
