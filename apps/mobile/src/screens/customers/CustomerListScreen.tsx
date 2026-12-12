// GOLDEN SCREEN: copy this shape. Read with a hook from @/data, render with the UI kit, navigate with routes,
// every visible string through t(), an empty state, the primary action at the bottom.
import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { formatDateTime, type CustomerListItem } from '@khata/core';
import { Button, ListRow, MoneyText, Screen } from '@/components/ui';
import { useCustomers } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, minTouch, radius, spacing } from '@/theme';

export default function CustomerListScreen() {
  const t = useT();
  const [search, setSearch] = useState('');
  const customers = useCustomers({ search, sort: 'name' });

  const renderItem = ({ item }: { item: CustomerListItem }) => (
    <ListRow
      title={item.name}
      subtitle={item.lastActivityAt ? t('customers.lastActivity', 'Last: {when}', { when: formatDateTime(item.lastActivityAt) }) : item.phone}
      right={
        <View style={styles.right}>
          <MoneyText paise={item.balancePaise} kind="balance" size="lg" />
          <Text style={styles.label}>
            {item.balancePaise > 0 ? t('customers.due', 'Due') : item.balancePaise < 0 ? t('customers.advance', 'Advance') : t('customers.settled', 'Settled')}
          </Text>
        </View>
      }
      onPress={() => router.push(routes.customer(item.id))}
    />
  );

  return (
    <Screen
      title={t('customers.title', 'Customers')}
      back={false}
      scroll={false}
      footer={<Button label={t('customers.add', 'Add customer')} icon="account-plus" onPress={() => router.push(routes.newCustomer())} />}
    >
      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder={t('customers.search', 'Search name or phone')}
        placeholderTextColor={colors.muted}
        accessibilityLabel={t('customers.search', 'Search name or phone')}
        autoCorrect={false}
      />
      <FlatList
        data={customers}
        keyExtractor={(c) => c.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text style={styles.empty}>
            {search ? t('customers.noMatch', 'No customer matches "{q}"', { q: search }) : t('customers.empty', 'No customers yet. Add your first customer.')}
          </Text>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { minHeight: minTouch, margin: spacing.lg, paddingHorizontal: spacing.lg, borderRadius: radius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, fontSize: fontSize.md, color: colors.text },
  right: { alignItems: 'flex-end' },
  label: { fontSize: fontSize.sm, color: colors.muted },
  empty: { padding: spacing.xl, textAlign: 'center', fontSize: fontSize.md, color: colors.muted },
});
