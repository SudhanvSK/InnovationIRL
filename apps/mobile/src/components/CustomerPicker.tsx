import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { WALKIN_CUSTOMER_ID } from '@khata/core';
import {
  Avatar,
  Card,
  Chip,
  EmptyState,
  ListRow,
  MoneyText,
  SearchBar,
  SectionHeader,
} from '@/components/ui';
import { useCustomer, useCustomers, useRecentCustomers } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, radius, spacing } from '@/theme';

export type CustomerPickerProps = {
  value: string | null;
  onChange: (customerId: string | null) => void;
  allowWalkIn?: boolean;
};

export function CustomerPicker({ value, onChange, allowWalkIn = true }: CustomerPickerProps) {
  const t = useT();
  const [search, setSearch] = useState('');

  const selectedDetail = useCustomer(value ?? '');
  const recent = useRecentCustomers(6);
  const allCustomers = useCustomers({ search: '' });
  const searchResults = useCustomers({ search });

  const isWalkIn = value === WALKIN_CUSTOMER_ID;
  const selectedCustomer =
    selectedDetail ??
    recent.find((c) => c.id === value) ??
    allCustomers.find((c) => c.id === value) ??
    null;

  if (value !== null) {
    const displayName = isWalkIn
      ? t('sale.walkIn', 'Walk-in (cash)')
      : selectedCustomer?.name ?? t('customer.title', 'Customer');
    const balancePaise = selectedCustomer?.balancePaise ?? 0;

    return (
      <Card style={styles.selectedCard}>
        <View style={styles.selectedRow}>
          <Avatar name={displayName} size={44} />
          <View style={styles.selectedMeta}>
            <Text style={styles.selectedName} numberOfLines={1}>
              {displayName}
            </Text>
            {isWalkIn ? (
              <Text style={styles.walkInSub}>{t('sale.walkInSub', 'Cash sale')}</Text>
            ) : (
              <View style={styles.balanceRow}>
                <Text style={styles.balanceLabel}>
                  {balancePaise > 0
                    ? t('customers.due', 'Due')
                    : balancePaise < 0
                      ? t('customers.advance', 'Advance')
                      : t('customers.settled', 'Settled')}
                </Text>
                <MoneyText paise={balancePaise} kind="balance" size="md" />
              </View>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('sale.changeCustomer', 'Change')}
            hitSlop={10}
            onPress={() => onChange(null)}
            style={({ pressed }) => [styles.changeBtn, pressed && styles.pressed]}
          >
            <Text style={styles.changeText}>{t('sale.changeCustomer', 'Change')}</Text>
          </Pressable>
        </View>
      </Card>
    );
  }

  const trimmed = search.trim();

  return (
    <Card style={styles.pickerCard}>
      <SectionHeader
        title={t('sale.selectCustomer', 'Select customer')}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('customers.newCustomer', 'New customer')}
            hitSlop={10}
            onPress={() => router.push(routes.newCustomer())}
            style={({ pressed }) => [styles.newLink, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons
              name="account-plus"
              size={18}
              color={colors.primary}
              accessibilityLabel={t('customers.newCustomer', 'New customer')}
            />
            <Text style={styles.newLinkText}>{`+ ${t('customers.newCustomer', 'New customer')}`}</Text>
          </Pressable>
        }
      />

      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder={t('customers.search', 'Search name or phone')}
      />

      {trimmed.length > 0 ? (
        searchResults.length === 0 ? (
          <EmptyState
            icon="account-group"
            title={t('customers.noMatch', 'No customer matches "{q}"', { q: trimmed })}
            actionLabel={t('customers.newCustomer', 'New customer')}
            onAction={() => router.push(routes.newCustomer())}
          />
        ) : (
          <View style={styles.resultsList}>
            {searchResults.slice(0, 8).map((c) => (
              <ListRow
                key={c.id}
                title={c.name}
                right={<MoneyText paise={c.balancePaise} kind="balance" size="md" />}
                onPress={() => {
                  setSearch('');
                  onChange(c.id);
                }}
              />
            ))}
          </View>
        )
      ) : (
        <View style={styles.recentWrap}>
          <Text style={styles.recentLabel}>{t('sale.recentCustomers', 'Recent customers')}</Text>
          {!allowWalkIn && recent.length === 0 ? (
            <Text style={styles.emptyRecent}>
              {t('sale.noRecentCustomers', 'No recent customers yet. Search or add one.')}
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.chipsRow}
            >
              {allowWalkIn ? (
                <Chip
                  label={t('sale.walkIn', 'Walk-in (cash)')}
                  icon="cash"
                  onPress={() => onChange(WALKIN_CUSTOMER_ID)}
                />
              ) : null}
              {recent.map((c) => (
                <Chip key={c.id} label={c.name} onPress={() => onChange(c.id)} />
              ))}
            </ScrollView>
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  selectedCard: { padding: spacing.md },
  selectedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  selectedMeta: { flex: 1, gap: 2 },
  selectedName: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  walkInSub: { fontSize: fontSize.sm, color: colors.muted },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  balanceLabel: { fontSize: fontSize.sm, color: colors.muted },
  changeBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  changeText: { fontSize: fontSize.md, fontWeight: '700', color: colors.primary },
  pressed: { opacity: 0.75 },
  pickerCard: { gap: spacing.md },
  newLink: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  newLinkText: { fontSize: fontSize.md, fontWeight: '700', color: colors.primary },
  resultsList: {
    marginHorizontal: -spacing.lg,
    marginBottom: -spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    overflow: 'hidden',
    borderBottomLeftRadius: radius,
    borderBottomRightRadius: radius,
  },
  recentWrap: { gap: spacing.xs },
  recentLabel: { fontSize: fontSize.sm, fontWeight: '600', color: colors.muted },
  emptyRecent: { fontSize: fontSize.sm, color: colors.muted, paddingVertical: spacing.xs },
  chipsRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs },
});
