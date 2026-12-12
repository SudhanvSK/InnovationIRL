// Reminders list screen (task D6). Lists active customers with balance due, sorted by due descending.
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { formatDateTime, formatPaise, sumPaise, type CustomerListItem } from '@khata/core';
import { Avatar, Card, EmptyState, MoneyText, Screen } from '@/components/ui';
import { useCustomers } from '@/data';
import { useT } from '@/i18n';
import { routes } from '@/routes';
import { colors, fontSize, minTouch, spacing } from '@/theme';

export default function ReminderListScreen() {
  const t = useT();
  const customers = useCustomers({ sort: 'balance' });
  const debtors = customers.filter((c) => c.balancePaise > 0 && !c.archived);
  const totalDuePaise = sumPaise(debtors.map((c) => c.balancePaise));

  const renderItem = ({ item }: { item: CustomerListItem }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${formatPaise(item.balancePaise)}`}
      onPress={() => router.push(routes.reminder(item.id))}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Avatar name={item.name} size={44} />
      <View style={styles.texts}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {item.lastActivityAt
            ? t('customers.lastActivity', 'Last: {when}', { when: formatDateTime(item.lastActivityAt) })
            : t('customers.due', 'Due')}
        </Text>
      </View>
      <View style={styles.right}>
        <MoneyText paise={item.balancePaise} kind="balance" size="lg" />
        <Text style={styles.dueLabel}>{t('customers.due', 'Due')}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color={colors.muted} />
    </Pressable>
  );

  return (
    <Screen title={t('reminders.title', 'Reminders')} scroll={false}>
      {debtors.length > 0 ? (
        <View style={styles.headerWrap}>
          <Card style={styles.headerCard}>
            <Text style={styles.headerText}>
              {t('reminders.headerCount', '{count} customers owe {total}', {
                count: debtors.length,
                total: formatPaise(totalDuePaise),
              })}
            </Text>
          </Card>
        </View>
      ) : null}

      <FlatList
        data={debtors}
        keyExtractor={(c) => c.id}
        renderItem={renderItem}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <EmptyState
            icon="bell-ring"
            title={t('reminders.empty', 'No dues. Nothing to remind.')}
          />
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerWrap: { padding: spacing.lg, paddingBottom: spacing.sm },
  headerCard: { paddingVertical: spacing.md },
  headerText: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  row: {
    minHeight: minTouch + 12,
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
  texts: { flex: 1 },
  name: { fontSize: fontSize.lg, fontWeight: '600', color: colors.text },
  sub: { fontSize: fontSize.sm, color: colors.muted, marginTop: 2 },
  right: { alignItems: 'flex-end' },
  dueLabel: { fontSize: fontSize.sm, color: colors.muted },
});
